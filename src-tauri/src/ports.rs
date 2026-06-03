use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::process::Command;

#[cfg(windows)]
use std::ffi::OsString;
#[cfg(windows)]
use std::os::windows::ffi::OsStringExt;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use windows_sys::Win32::Foundation::CloseHandle;
#[cfg(windows)]
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortRecord {
    protocol: String,
    local_address: String,
    port: u16,
    remote_address: String,
    state: String,
    pid: u32,
    process_name: String,
    process_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessDetail {
    pid: u32,
    name: String,
    path: String,
    command_line: String,
    creation_date: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawProcess {
    process_id: u32,
    name: Option<String>,
    executable_path: Option<String>,
    command_line: Option<String>,
    creation_date: Option<String>,
}

#[tauri::command]
pub fn scan_ports() -> Result<Vec<PortRecord>, String> {
    let process_map = read_process_map().unwrap_or_default();
    let output = hidden_command("netstat")
        .args(["-ano"])
        .output()
        .map_err(|error| format!("无法执行 netstat：{error}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    let content = String::from_utf8_lossy(&output.stdout);
    let mut records = Vec::new();
    let mut seen = HashSet::new();

    for line in content.lines() {
        if let Some(record) = parse_netstat_line(line, &process_map) {
            let key = format!(
                "{}-{}-{}-{}-{}",
                record.protocol,
                record.local_address,
                record.remote_address,
                record.state,
                record.pid
            );

            if seen.insert(key) {
                records.push(record);
            }
        }
    }

    records.sort_by(|left, right| {
        left.port
            .cmp(&right.port)
            .then_with(|| left.protocol.cmp(&right.protocol))
            .then_with(|| left.pid.cmp(&right.pid))
    });

    Ok(records)
}

#[tauri::command]
pub fn get_process_detail(pid: u32) -> Result<ProcessDetail, String> {
    if pid == 0 {
        return Err("PID 无效".to_string());
    }

    let process_map = read_process_map().unwrap_or_default();
    let process = process_map.get(&pid);
    let path = resolve_process_path(pid, process);
    let name = resolve_process_name(process, path.as_deref());

    Ok(ProcessDetail {
        pid,
        name,
        path: path.unwrap_or_default(),
        command_line: process
            .and_then(|item| clean_optional_string(item.command_line.clone()))
            .unwrap_or_default(),
        creation_date: process
            .and_then(|item| clean_optional_string(item.creation_date.clone()))
            .unwrap_or_default(),
    })
}

#[tauri::command]
pub fn kill_process(pid: u32) -> Result<(), String> {
    if pid <= 4 {
        return Err("系统核心进程不允许结束".to_string());
    }

    let output = hidden_command("taskkill")
        .args(["/PID", &pid.to_string(), "/F"])
        .output()
        .map_err(|error| format!("无法执行 taskkill：{error}"))?;

    if output.status.success() {
        return Ok(());
    }

    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let message = if stderr.is_empty() { stdout } else { stderr };

    Err(if message.is_empty() {
        "结束进程失败，请尝试以管理员身份运行".to_string()
    } else {
        message
    })
}

fn parse_netstat_line(line: &str, process_map: &HashMap<u32, RawProcess>) -> Option<PortRecord> {
    let trimmed = line.trim();

    if !(trimmed.starts_with("TCP") || trimmed.starts_with("UDP")) {
        return None;
    }

    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    let protocol = parts.first()?.to_string();

    match protocol.as_str() {
        "TCP" => parse_tcp_line(&parts, process_map),
        "UDP" => parse_udp_line(&parts, process_map),
        _ => None,
    }
}

fn parse_tcp_line(parts: &[&str], process_map: &HashMap<u32, RawProcess>) -> Option<PortRecord> {
    if parts.len() < 5 {
        return None;
    }

    let local_address = parts[1].to_string();
    let remote_address = parts[2].to_string();
    let state = parts[3].to_string();
    let pid = parts[4].parse::<u32>().ok()?;
    let port = parse_port(&local_address)?;

    Some(build_record(
        "TCP",
        local_address,
        port,
        remote_address,
        state,
        pid,
        process_map,
    ))
}

fn parse_udp_line(parts: &[&str], process_map: &HashMap<u32, RawProcess>) -> Option<PortRecord> {
    if parts.len() < 4 {
        return None;
    }

    let local_address = parts[1].to_string();
    let remote_address = parts[2].to_string();
    let pid = parts[3].parse::<u32>().ok()?;
    let port = parse_port(&local_address)?;

    Some(build_record(
        "UDP",
        local_address,
        port,
        remote_address,
        "LISTENING".to_string(),
        pid,
        process_map,
    ))
}

fn build_record(
    protocol: &str,
    local_address: String,
    port: u16,
    remote_address: String,
    state: String,
    pid: u32,
    process_map: &HashMap<u32, RawProcess>,
) -> PortRecord {
    let process = process_map.get(&pid);
    let process_path = resolve_process_path(pid, process);
    let process_name = resolve_process_name(process, process_path.as_deref());

    PortRecord {
        protocol: protocol.to_string(),
        local_address,
        port,
        remote_address,
        state,
        pid,
        process_name,
        process_path: process_path.unwrap_or_default(),
    }
}

fn parse_port(address: &str) -> Option<u16> {
    let part = address.rsplit(':').next()?.trim_matches(']');
    part.parse::<u16>().ok()
}

fn read_process_map() -> Result<HashMap<u32, RawProcess>, String> {
    let script = r#"
$OutputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
Get-CimInstance Win32_Process |
  Select-Object ProcessId,Name,ExecutablePath,CommandLine,CreationDate |
  ConvertTo-Json -Compress
"#;

    let output = hidden_command("powershell")
        .args(["-NoProfile", "-Command", script])
        .output()
        .map_err(|error| format!("无法读取进程列表：{error}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();

    if text.is_empty() {
        return Ok(HashMap::new());
    }

    let processes = if text.starts_with('[') {
        serde_json::from_str::<Vec<RawProcess>>(&text)
            .map_err(|error| format!("进程列表解析失败：{error}"))?
    } else {
        vec![serde_json::from_str::<RawProcess>(&text)
            .map_err(|error| format!("进程信息解析失败：{error}"))?]
    };

    Ok(processes
        .into_iter()
        .map(|process| (process.process_id, process))
        .collect())
}

fn resolve_process_path(pid: u32, process: Option<&RawProcess>) -> Option<String> {
    process
        .and_then(|item| clean_optional_string(item.executable_path.clone()))
        .or_else(|| query_process_path(pid))
}

fn resolve_process_name(process: Option<&RawProcess>, path: Option<&str>) -> String {
    process
        .and_then(|item| clean_optional_string(item.name.clone()))
        .or_else(|| path.and_then(process_name_from_path))
        .unwrap_or_else(|| "未知进程".to_string())
}

fn clean_optional_string(value: Option<String>) -> Option<String> {
    value
        .map(|text| text.trim().to_string())
        .filter(|text| !text.is_empty())
}

fn process_name_from_path(path: &str) -> Option<String> {
    Path::new(path)
        .file_name()
        .and_then(|name| name.to_str())
        .map(|name| name.to_string())
        .filter(|name| !name.is_empty())
}

#[cfg(windows)]
fn query_process_path(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);

        if handle.is_null() {
            return None;
        }

        let mut buffer = vec![0u16; 32768];
        let mut size = buffer.len() as u32;
        let success = QueryFullProcessImageNameW(handle, 0, buffer.as_mut_ptr(), &mut size);
        CloseHandle(handle);

        if success == 0 || size == 0 {
            return None;
        }

        buffer.truncate(size as usize);
        OsString::from_wide(&buffer).into_string().ok()
    }
}

#[cfg(not(windows))]
fn query_process_path(_pid: u32) -> Option<String> {
    None
}

fn hidden_command(program: &str) -> Command {
    let mut command = Command::new(program);

    #[cfg(windows)]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    command
}

#[cfg(test)]
mod tests {
    use super::{parse_port, process_name_from_path};

    #[test]
    fn parse_ipv4_port() {
        assert_eq!(parse_port("127.0.0.1:8080"), Some(8080));
    }

    #[test]
    fn parse_ipv6_port() {
        assert_eq!(parse_port("[::]:443"), Some(443));
    }

    #[test]
    fn read_process_name_from_path() {
        assert_eq!(
            process_name_from_path("C:\\Windows\\System32\\notepad.exe"),
            Some("notepad.exe".to_string())
        );
    }
}
