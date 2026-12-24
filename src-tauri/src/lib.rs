use tauri::Manager;

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim().to_string();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("URL inválida para apertura externa.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &trimmed])
            .spawn()
            .map_err(|e| format!("No se pudo abrir el navegador: {}", e))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&trimmed)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el navegador: {}", e))?;
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&trimmed)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el navegador: {}", e))?;
        return Ok(());
    }

    #[allow(unreachable_code)]
    Err("Apertura externa no soportada en esta plataforma.".to_string())
}

mod security {
    pub mod anti_debug;
    pub mod process_monitor;
    pub mod integrity;
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Ejecutar monitores de seguridad SOLAMENTE en Windows
    #[cfg(target_os = "windows")]
    {
        security::anti_debug::start_anti_debug_monitor();
        security::process_monitor::start_process_monitor();
    }

    // Verificación de integridad en background sin bloquear el hilo principal ni cerrar el juego
    #[cfg(not(mobile))]
    {
        tauri::async_runtime::spawn(async move {
            if let Ok(hash) = security::integrity::calculate_exe_hash() {
                eprintln!("[SECURITY] Executable Fingerprint (SHA-256): {}", hash);
                match security::integrity::verify_with_supabase(&hash).await {
                    Ok(true) => eprintln!("[SECURITY] Binario verificado correctamente con Supabase."),
                    Ok(false) => eprintln!("[SECURITY] Advertencia: Hash de binario no registrado en Supabase."),
                    Err(e) => eprintln!("[SECURITY] Advertencia al conectar con verificación de hash: {}", e),
                }
            }
        });
    }

    let mut builder = tauri::Builder::default()
        .runtime(tauri_runtime_wry::Wry::default());

    // single-instance solo disponible en Desktop
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // Si ya existe una instancia, enfocar su ventana en lugar de crashear
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .invoke_handler(tauri::generate_handler![open_external_url])
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
