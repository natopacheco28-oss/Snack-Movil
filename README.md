# Snack Movil

App Android (Capacitor + React + Vite + TypeScript) que funciona como extensión de toma de órdenes y cocina para **Snack Pro** (POS de escritorio). Se conecta por WiFi (TCP local) al POS. No usa backend ni base de datos local persistente.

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

## Build y sincronizar Android

```sh
npm run build
npx cap sync android
```

O:

```sh
npm run cap:sync
```

## Abrir en Android Studio

```sh
npx cap open android
```

Genera el APK desde Android Studio (Build > Build Bundle(s) / APK(s)).

## Permisos Android

- INTERNET
- ACCESS_NETWORK_STATE
- ACCESS_WIFI_STATE
- CAMERA

## Conexión

1. Escanea el QR del POS (JSON: `{"ip":"...","port":5510,"token":"1208","app":"SnackPro"}`).
2. Escribe tu nombre y elige rol (Mesero, Cocina o Principal).
3. Pulsa "Conectar". La IP/puerto se muestran en pantalla.

Protocolo TCP del POS: JSON terminado en `\n`, puerto por defecto 5510, token por defecto `1208`.