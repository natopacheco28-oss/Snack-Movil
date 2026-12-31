# Snack Movil

App Android (Capacitor + React + Vite + TypeScript) para operar un snack bar desde el teléfono o tableta **sin necesidad de una PC**.

- **Caja**: es la principal. Guarda el catálogo, las mesas, los meseros y las comandas en el propio dispositivo, y abre un servidor TCP local (puerto 5510) para que los demás equipos se conecten por Wi‑Fi.
- **Mesero**: no pide usuario ni contraseña. Al elegir el rol se abre la cámara para escanear el QR de la Caja; luego toma comandas y sigue su estado.
- **Cocina**: no pide usuario ni contraseña. Escanea el QR de la Caja y actualiza el estado de las comandas.

## Requisitos

- Node.js 18+
- Android Studio + SDK (API 34)
- JDK 17+ (recomendado 21)

## Instalación

```sh
npm install
```

## Desarrollo web

```sh
npm run dev
```

El modo Caja usa el servidor local nativo; en la vista web solo se puede ver el inicio de sesión y la interfaz.

## Build y sincronizar Android

```sh
npm run build
npx cap sync android
```

O:

```sh
npm run cap:sync
```

## APK

```sh
cd android
./gradlew assembleDebug
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Acceso

1. Abre la app: pregunta **qué rol quieres usar** (Caja, Mesero o Cocina).
2. **Caja** pide usuario y contraseña: `nato` / `1208`.
3. **Mesero** y **Cocina** piden automáticamente escanear el QR de la Caja (o escribir su IP y puerto).
4. En la Caja, el botón **Emparejar** muestra el QR con `{"ip","port":5510,"token":"1208","app":"SnackPro"}`.
5. Todos los equipos deben estar en el mismo Wi‑Fi del negocio.

## Funciones de la Caja

- **Comandas**: ver comandas activas, cambiar estado (en preparación, lista) y cobrar.
- **Catálogo**: agregar, editar y eliminar productos (nombre, precio, categoría).
- **Mesas**: agregar, editar y eliminar mesas.
- **Conexión**: ver IP/puerto y mostrar el QR para meseros y cocina.

La Caja incluye un catálogo y mesas de ejemplo que se pueden editar o eliminar. Los datos se guardan en el dispositivo de la Caja.

## Permisos Android

- INTERNET
- ACCESS_NETWORK_STATE
- ACCESS_WIFI_STATE
- CAMERA
- WAKE_LOCK
- FOREGROUND_SERVICE / FOREGROUND_SERVICE_DATA_SYNC
- POST_NOTIFICATIONS

## Protocolo TCP

JSON terminado en `\n`, puerto por defecto 5510, token por defecto `1208`. El servidor local de la Caja responde las acciones de Snack Pro (`ping`, `login`, `menu`, `tables`, `comandas`, `new_comanda`, `set_status`, etc.) y acciones locales de administración (`save_product`, `delete_product`, `save_table`, `delete_table`).
