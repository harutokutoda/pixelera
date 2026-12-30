mod pixelera;
use pixelera::Pixelera;

#[tauri::command]
fn pixelera_score(state: tauri::State<'_, Option<Pixelera>>, score: i64) {
    if let Some(p) = state.inner() { p.score(score); }
}

#[tauri::command]
fn pixelera_unlock(state: tauri::State<'_, Option<Pixelera>>, id: String) {
    if let Some(p) = state.inner() { p.unlock(&id); }
}

#[tauri::command]
fn pixelera_stat(state: tauri::State<'_, Option<Pixelera>>, key: String, amount: i64) {
    if let Some(p) = state.inner() { p.add_stat(&key, amount); }
}

#[tauri::command]
fn pixelera_save(state: tauri::State<'_, Option<Pixelera>>, data: String) {
    if let Some(p) = state.inner() { p.save("main", &data); }
}

#[tauri::command]
fn pixelera_load(state: tauri::State<'_, Option<Pixelera>>) -> Result<Option<String>, String> {
    if let Some(p) = state.inner() {
        return p.try_load("main");
    }
    // Not connected. Only a missing database means Pixelera is absent.
    let db = std::env::var_os("APPDATA")
        .map(|a| std::path::PathBuf::from(a).join("Pixelera").join("pixelera.db"));
    match db.map(|path| path.try_exists()) {
        None | Some(Ok(false)) => Ok(None),
        _ => Err("Pixelera is installed but could not be opened".into()),
    }
}

pub fn run() {
    tauri::Builder::default()
        .manage({
            let pixelera = Pixelera::connect("retro-road-driver-2d");
            if let Some(p) = &pixelera {
                p.add_achievement("high-score", "High Scorer", "Drive 1,000 metres in one run");
            }
            pixelera
        })
        .invoke_handler(tauri::generate_handler![pixelera_score, pixelera_unlock, pixelera_stat, pixelera_save, pixelera_load])
        .run(tauri::generate_context!())
        .expect("error while running the game");
}
