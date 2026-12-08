// رقم واتساب المكتب (مثال: 9665xxxxxxxx) من متغير البيئة. إذا ما انضبط تختفي أزرار واتساب.
export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");

export function waLink(text?: string, to: string = WHATSAPP) {
  if (!to) return "";
  return `https://wa.me/${to}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
