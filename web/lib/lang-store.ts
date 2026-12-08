// لغة الواجهة الحالية خارج React: تستخدمها errMsg فقط (تُستدعى من أحداث المتصفح، ليس أثناء العرض على الخادم)
export type Lang = "ar" | "en";

export const LANG_COOKIE = "lang";

let current: Lang = "ar";

export function currentLang(): Lang {
  return current;
}

export function rememberLang(l: Lang) {
  current = l;
}
