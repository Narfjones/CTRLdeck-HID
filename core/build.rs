fn main() {
    let target_os = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os == "macos" {
        println!("cargo:rerun-if-changed=native/macos_audio.m");
        println!("cargo:rerun-if-changed=native/macos_input.m");

        cc::Build::new()
            .file("native/macos_audio.m")
            .file("native/macos_input.m")
            .flag("-fobjc-arc")
            .flag("-Wno-deprecated-declarations")
            .compile("ctrldeck_macos_native");

        println!("cargo:rustc-link-lib=framework=CoreAudio");
        println!("cargo:rustc-link-lib=framework=AudioToolbox");
        println!("cargo:rustc-link-lib=framework=CoreFoundation");
        println!("cargo:rustc-link-lib=framework=CoreGraphics");
        println!("cargo:rustc-link-lib=framework=AppKit");
        println!("cargo:rustc-link-lib=framework=Foundation");
    }
}
