// src/sources/ klasöründeki her dosya (alt çizgiyle başlamayanlar) otomatik bir kaynak olarak yüklenir.
const mods = import.meta.glob(['./*.js', '!./_*.js', '!./index.js'], { eager: true });
export const allSources = Object.values(mods).map((m) => m.default).filter((s) => s && s.id);
export const sourceById = (id) => allSources.find((s) => s.id === id);
