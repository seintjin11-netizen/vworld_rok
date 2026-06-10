# vworld_rok

Spring Boot + JSP + VWorld/Cesium maritime situational map project.

## Repository layout

- `vworld_rok/`: Spring Boot application.
- `vworld_rok_data/`: runtime GeoJSON data used by the application.

Only the deployment/runtime data currently referenced by the app is tracked:

- `vworld_rok_data/global-ocean-hybrid/`
- `vworld_rok_data/pohang/`

The larger backup/source data folders are intentionally excluded from Git.

## Run locally

```powershell
cd vworld_rok
.\mvnw.cmd spring-boot:run
```

The app defaults to reading data from `../vworld_rok_data`. You can override the paths with:

```powershell
$env:SEA_MASK_GLOBAL_CHUNKS_MANIFEST='file:C:/path/to/vworld_rok_data/global-ocean-hybrid/hybrid_ocean_manifest.json'
$env:POHANG_TSS_DATA_DIR='file:C:/path/to/vworld_rok_data/pohang/'
$env:SEA_MASK_GLOBAL_CACHE_DIR='C:/path/to/writable/cache'
```

## Vercel note

This repository is organized so the application and data are in one GitHub repo. Vercel can import monorepos from GitHub, but this application is a Spring Boot/JSP server app rather than a native Vercel frontend framework. If deploying through Vercel, verify the Java runtime strategy or split the frontend/static assets from the Spring Boot backend.
