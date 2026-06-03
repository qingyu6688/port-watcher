use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchedPort {
    id: String,
    port: u16,
    protocol: String,
    name: String,
    note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    refresh_interval: u64,
    auto_refresh: bool,
    dark_mode: bool,
    watched_ports: Vec<WatchedPort>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            refresh_interval: 5,
            auto_refresh: true,
            dark_mode: false,
            watched_ports: vec![
                WatchedPort {
                    id: "dev-vite".to_string(),
                    port: 1420,
                    protocol: "TCP".to_string(),
                    name: "前端开发服务".to_string(),
                    note: "Vite 本地调试端口".to_string(),
                },
                WatchedPort {
                    id: "mysql".to_string(),
                    port: 3306,
                    protocol: "TCP".to_string(),
                    name: "MySQL".to_string(),
                    note: "数据库默认端口".to_string(),
                },
            ],
        }
    }
}

#[tauri::command]
pub fn read_settings(app: AppHandle) -> Result<AppSettings, String> {
    let path = settings_path(&app)?;

    if !path.exists() {
        return Ok(AppSettings::default());
    }

    let content =
        fs::read_to_string(&path).map_err(|error| format!("读取设置文件失败：{error}"))?;
    serde_json::from_str::<AppSettings>(&content)
        .map_err(|error| format!("设置文件解析失败：{error}"))
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: AppSettings) -> Result<(), String> {
    let path = settings_path(&app)?;

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("创建设置目录失败：{error}"))?;
    }

    let content = serde_json::to_string_pretty(&settings)
        .map_err(|error| format!("设置序列化失败：{error}"))?;
    fs::write(&path, content).map_err(|error| format!("保存设置失败：{error}"))
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| format!("无法定位配置目录：{error}"))?;

    Ok(dir.join("settings.json"))
}
