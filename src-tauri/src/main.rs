#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ports;
mod settings;

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            ports::scan_ports,
            ports::get_process_detail,
            ports::kill_process,
            settings::read_settings,
            settings::save_settings
        ])
        .run(tauri::generate_context!())
        .expect("端口监听工具启动失败");
}
