import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

let activeListener: { remove: () => Promise<void> } | null = null;
let scanning = false;

export async function requestCameraPermission(): Promise<boolean> {
  try {
    const current = await BarcodeScanner.checkPermissions();
    if (current.camera === 'granted') return true;
    if (current.camera === 'denied') return false;
    const requested = await BarcodeScanner.requestPermissions();
    return requested.camera === 'granted';
  } catch (error) {
    console.error('Error solicitando permiso de cámara:', error);
    return false;
  }
}

export async function startQRScanner(
  onDetected: (value: string) => void,
  onError?: (message: string) => void,
): Promise<void> {
  if (scanning) return;
  try {
    const permission = await requestCameraPermission();
    if (!permission) {
      onError?.('Es necesario permitir el acceso a la cámara para escanear el QR.');
      return;
    }
    const availability = await BarcodeScanner.isSupported();
    if (!availability.supported) {
      onError?.('El escáner QR no está disponible en este dispositivo.');
      return;
    }
    document.body.classList.add('barcode-scanner-active');
    document.documentElement.classList.add('barcode-scanner-active');
    scanning = true;
    activeListener = await BarcodeScanner.addListener('barcodesScanned', async (event) => {
      const qr = event.barcodes.find((b) => b.format === BarcodeFormat.QrCode && Boolean(b.rawValue));
      if (!qr?.rawValue) return;
      const value = qr.rawValue;
      await stopQRScanner();
      onDetected(value);
    });
    await BarcodeScanner.startScan({ formats: [BarcodeFormat.QrCode] });
  } catch (error) {
    console.error('Error iniciando escáner QR:', error);
    await stopQRScanner();
    onError?.('No se pudo iniciar la cámara. Comprueba los permisos y vuelve a intentarlo.');
  }
}

export async function stopQRScanner(): Promise<void> {
  const listener = activeListener;
  activeListener = null;
  try {
    if (listener) {
      await Promise.race([listener.remove(), new Promise((r) => setTimeout(r, 1500))]);
    }
    if (scanning) {
      await Promise.race([BarcodeScanner.stopScan(), new Promise((r) => setTimeout(r, 1500))]);
    }
  } catch (error) {
    console.error('Error deteniendo escáner:', error);
  } finally {
    scanning = false;
    document.body.classList.remove('barcode-scanner-active');
    document.documentElement.classList.remove('barcode-scanner-active');
  }
}

export async function openCameraSettings(): Promise<void> {
  try { await BarcodeScanner.openSettings(); } catch { /* ignore */ }
}
