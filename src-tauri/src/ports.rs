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

#[derive(Debug, Clone)]
struct NetstatRecord {
    protocol: String,
    local_address: String,
    port: u16,
    remote_address: String,
    state: String,
    pid: u32,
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
    let output = hidden_command("netstat")
        .args(["-ano"])
        .output()
        .map_err(|error| format!("无法执行 netstat：{error}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    let content = String::from_utf8_lossy(&output.stdout);
    let mut raw_records = Vec::new();
    let mut process_ids = HashSet::new();

    for line in content.lines() {
        if let Some(record) = parse_netstat_line(line) {
            process_ids.insert(record.pid);
            raw_records.push(record);
        }
    }

    let process_map = read_process_map_for_pids(&process_ids).unwrap_or_default();
    let mut records = Vec::new();
    let mut seen = HashSet::new();

    for raw_record in raw_records {
        let key = format!(
            "{}-{}-{}-{}-{}",
            raw_record.protocol,
            raw_record.local_address,
            raw_record.remote_address,
            raw_record.state,
            raw_record.pid
        );

        if seen.insert(key) {
            records.push(build_record(raw_record, &process_map));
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

    let process_map = read_process_map_for_pids(&HashSet::from([pid])).unwrap_or_default();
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

fn parse_netstat_line(line: &str) -> Option<NetstatRecord> {
    let trimmed = line.trim();

    if !(trimmed.starts_with("TCP") || trimmed.starts_with("UDP")) {
        return None;
    }

    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    let protocol = parts.first()?.to_string();

    match protocol.as_str() {
        "TCP" => parse_tcp_line(&parts),
        "UDP" => parse_udp_line(&parts),
        _ => None,
    }
}

fn parse_tcp_line(parts: &[&str]) -> Option<NetstatRecord> {
    if parts.len() < 5 {
        return None;
    }

    let local_address = parts[1].to_string();
    let remote_address = parts[2].to_string();
    let state = parts[3].to_string();
    let pid = parts[4].parse::<u32>().ok()?;
    let port = parse_port(&local_address)?;

    Some(NetstatRecord {
        protocol: "TCP".to_string(),
        local_address,
        port,
        remote_address,
        state,
        pid,
    })
}

fn parse_udp_line(parts: &[&str]) -> Option<NetstatRecord> {
    if parts.len() < 4 {
        return None;
    }

    let local_address = parts[1].to_string();
    let remote_address = parts[2].to_string();
    let pid = parts[3].parse::<u32>().ok()?;
    let port = parse_port(&local_address)?;

    Some(NetstatRecord {
        protocol: "UDP".to_string(),
        local_address,
        port,
        remote_address,
        state: "LISTENING".to_string(),
        pid,
    })
}

fn build_record(raw_record: NetstatRecord, process_map: &HashMap<u32, RawProcess>) -> PortRecord {
    let process = process_map.get(&raw_record.pid);
    let process_path = resolve_process_path(raw_record.pid, process);
    let process_name = resolve_process_name(process, process_path.as_deref());

    PortRecord {
        protocol: raw_record.protocol,
        local_address: raw_record.local_address,
        port: raw_record.port,
        remote_address: raw_record.remote_address,
        state: raw_record.state,
        pid: raw_record.pid,
        process_name,
        process_path: process_path.unwrap_or_default(),
    }
}

fn parse_port(address: &str) -> Option<u16> {
    let part = address.rsplit(':').next()?.trim_matches(']');
    part.parse::<u16>().ok()
}

fn read_process_map_for_pids(
    process_ids: &HashSet<u32>,
) -> Result<HashMap<u32, RawProcess>, String> {
    if process_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let pid_list = process_ids
        .iter()
        .map(u32::to_string)
        .collect::<Vec<String>>()
        .join(",");

    let script = format!(
        r#"
$OutputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$processIds = @({pid_list})
Get-CimInstance Win32_Process |
  Where-Object {{ $processIds -contains [int]$_.ProcessId }} |
  ForEach-Object {{
    $path = $_.ExecutablePath
    $process = $null

    if ([string]::IsNullOrWhiteSpace($path)) {{
      try {{
        $process = Get-Process -Id $_.ProcessId -ErrorAction Stop
        $path = $process.Path
      }} catch {{}}
    }}

    if ([string]::IsNullOrWhiteSpace($path)) {{
      try {{
        if ($null -eq $process) {{
          $process = Get-Process -Id $_.ProcessId -ErrorAction Stop
        }}
        $path = $process.MainModule.FileName
      }} catch {{}}
    }}

    [PSCustomObject]@{{
      ProcessId = $_.ProcessId
      Name = $_.Name
      ExecutablePath = $path
      CommandLine = $_.CommandLine
      CreationDate = $_.CreationDate
    }}
  }} |
  ConvertTo-Json -Compress
"#
    );

    let output = hidden_command("powershell")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            &script,
        ])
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
    query_process_path(pid)
        .or_else(|| process.and_then(|item| clean_optional_string(item.executable_path.clone())))
        .or_else(|| unreadable_process_path_message(pid, process))
}

fn unreadable_process_path_message(pid: u32, process: Option<&RawProcess>) -> Option<String> {
    if pid == 0 {
        return Some("系统空闲进程，无可执行文件路径".to_string());
    }

    if pid == 4 {
        return Some("System 系统进程，无普通可执行文件路径".to_string());
    }

    let name = process
        .and_then(|item| clean_optional_string(item.executable_path.clone()))
        .or_else(|| process.and_then(|item| clean_optional_string(item.name.clone())));

    Some(match name {
        Some(value) => format!("{value} 路径受系统保护或权限不足，建议以管理员身份运行"),
        None => format!("PID {pid} 路径无法直接读取，可能已退出、受系统保护或权限不足"),
    })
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
    if !(path.contains('\\') || path.contains('/')) {
        return None;
    }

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
    use super::{parse_netstat_line, parse_port, process_name_from_path};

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

    #[test]
    fn parse_tcp_netstat_line() {
        let record = parse_netstat_line("TCP    0.0.0.0:3306    0.0.0.0:0    LISTENING    7680")
            .expect("应解析 TCP 监听记录");

        assert_eq!(record.protocol, "TCP");
        assert_eq!(record.port, 3306);
        assert_eq!(record.pid, 7680);
    }

    #[test]
    fn parse_udp_netstat_line() {
        let record =
            parse_netstat_line("UDP    0.0.0.0:5353    *:*    1024").expect("应解析 UDP 记录");

        assert_eq!(record.protocol, "UDP");
        assert_eq!(record.port, 5353);
        assert_eq!(record.pid, 1024);
    }

    #[cfg(windows)]
    #[test]
    fn read_current_process_path_with_windows_api() {
        let path = super::query_process_path(std::process::id()).expect("应读取当前进程路径");
        assert!(path.to_lowercase().ends_with(".exe"));
    }
}
