/* إطارات بروتوكول Firebase: الرسالة الطويلة يسبقها عدد أجزائها، و«0» نبض */
const PART = 16384;
export const MAX_PARTS = 1200;           // نحو 19 ميغا: فوق حدّ الكتابة في القاعدة

export function reader(onMessage) {
  let want = 0, parts = [];
  return (data) => {
    if (typeof data !== "string") throw new Error("binary");
    if (!want) {
      if (data.length <= 6 && /^\d+$/.test(data)) {
        want = +data;
        if (want > MAX_PARTS) throw new Error("too long");
        return;
      }
      return onMessage(JSON.parse(data));
    }
    parts.push(data);
    if (parts.length < want) return;
    const whole = parts.join("");
    want = 0; parts = [];
    onMessage(JSON.parse(whole));
  };
}

export function sendText(ws, text) {
  if (text.length <= PART) return ws.send(text);
  ws.send(String(Math.ceil(text.length / PART)));
  for (let i = 0; i < text.length; i += PART) ws.send(text.slice(i, i + PART));
}
