use serde_json::{json, Value};
use std::collections::HashSet;

// Each call runs in a fresh module instance. The host drops the instance after reading the result.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    vec![0; len].leak().as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn run(ptr: *const u8, len: usize) -> u64 {
    let request: Value = serde_json::from_slice(std::slice::from_raw_parts(ptr, len)).unwrap();
    let ignore_case = request["params"]["ignoreCase"].as_bool().unwrap();
    let input = request["input"].as_str().unwrap();
    let mut seen = HashSet::new();
    let lines: Vec<_> = input
        .lines()
        .filter(|line| !line.is_empty())
        .filter(|line| {
            seen.insert(if ignore_case {
                line.to_ascii_lowercase()
            } else {
                line.to_string()
            })
        })
        .collect();
    let body = lines.join("\n");
    let out = serde_json::to_vec(
        &json!([{"status":"ok","card":"lines","plaintextOutput":body,
        "data":{"body": body,"count":lines.len()}}]),
    )
    .unwrap()
    .leak();
    ((out.as_ptr() as u64) << 32) | out.len() as u64
}
