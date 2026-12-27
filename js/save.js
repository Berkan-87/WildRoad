// SaveManager: tüm kalıcı veri buradan geçer.
// İçi şu an localStorage; yarın sunucuya taşımak istersen sadece bu dosya değişir.
const KEY = "cliffTrail3d.save.v1";

const DEFAULT = {
  unlockedLevel: 0,        // kaçıncı level'a kadar açık (0-index)
  money: 0,
  upgrades: { engine:0, grip:0, armor:0, steering:0 },
  attempts: {},            // { levelId: denemeSayısı }
  completed: {},           // { levelId: true }
};

export const SaveManager = {
  _data: null,

  load() {
    if (this._data) return this._data;
    try {
      const raw = localStorage.getItem(KEY);
      this._data = raw ? { ...DEFAULT, ...JSON.parse(raw) } : { ...DEFAULT };
      // iç içe objeleri garanti et
      this._data.upgrades = { ...DEFAULT.upgrades, ...(this._data.upgrades||{}) };
      this._data.attempts = { ...(this._data.attempts||{}) };
      this._data.completed = { ...(this._data.completed||{}) };
    } catch {
      this._data = { ...DEFAULT };
    }
    return this._data;
  },

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.load())); } catch {}
  },

  reset() {
    this._data = { ...DEFAULT };
    this.save();
  },

  // --- kolaylık metodları ---
  getMoney() { return this.load().money; },
  addMoney(n) { const d = this.load(); d.money = Math.max(0, d.money + n); this.save(); return d.money; },

  isCompleted(levelId) { return !!this.load().completed[levelId]; },
  markCompleted(levelId) {
    const d = this.load();
    d.completed[levelId] = true;
    const idx = levelId - 1; // id'ler 1'den başlıyor
    if (idx >= d.unlockedLevel) d.unlockedLevel = Math.min(idx + 1, 999);
    this.save();
  },

  addAttempt(levelId) {
    const d = this.load();
    d.attempts[levelId] = (d.attempts[levelId] || 0) + 1;
    this.save();
  },
  getAttempts(levelId) { return this.load().attempts[levelId] || 0; },

  getUpgrade(key) { return this.load().upgrades[key] || 0; },
  setUpgrade(key, level) { const d = this.load(); d.upgrades[key] = level; this.save(); },
};