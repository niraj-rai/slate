/** Reads an image file and downsizes it so it fits comfortably in localStorage. */
export function fileToDataUrl(file: File, maxSize = 1400): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const src = reader.result as string;
      if (file.type === 'image/svg+xml') {
        const img = new Image();
        img.onload = () => resolve({ dataUrl: src, width: img.width || 300, height: img.height || 300 });
        img.onerror = reject;
        img.src = src;
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
        const type = file.type === 'image/png' || file.type === 'image/gif' ? 'image/png' : 'image/jpeg';
        resolve({ dataUrl: canvas.toDataURL(type, 0.85), width: w, height: h });
      };
      img.onerror = reject;
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
