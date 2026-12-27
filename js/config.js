// Tüm ayarlar burada. Oyun kodunda sihirli sayı olmasın.
export const CONFIG = {
  // Fizik / oyun sabitleri
  endDistancePad: 40,      // yolun bittiği yerden sonra eklenen boşluk
  rockStepBase: 7,         // taşlar arası mesafe (level cfg ile çarpılır)
  failRewardRatio: 0.15,   // başarısızlıkta verilen ödül oranı

  // Kontrol
  tiltDeadzone: 3,         // derece
  tiltMax: 22,             // bu açıda tam sapma
};

// Level tanımları. Zorluk eğrisi yukarıdan aşağıya artar.
// len: yol uzunluğu (m)
// halfWidth: yolun yarı genişliği (m)
// rockStep: taş aralığı (küçük = daha sık taş)
// bridges: [[başlangıçZ, bitişZ], ...] köprü aralıkları
// cxAmp / hyAmp: yolun kıvrım ve yükseklik genlik çarpanları
export const LEVELS = [
  { id:1, name:"İlk Yol",       len:250, halfWidth:5.0, rockStep:9, bridges:[],                      cxAmp:1.0, hyAmp:1.0, reward:50  },
  { id:2, name:"Köprü",         len:300, halfWidth:4.5, rockStep:8, bridges:[[140,170]],              cxAmp:1.0, hyAmp:1.0, reward:80  },
  { id:3, name:"Dar Geçit",     len:340, halfWidth:3.8, rockStep:7, bridges:[[100,125],[220,250]],    cxAmp:1.1, hyAmp:1.1, reward:120 },
  { id:4, name:"Virajlar",      len:380, halfWidth:3.5, rockStep:6, bridges:[[180,205]],              cxAmp:1.3, hyAmp:1.1, reward:160 },
  { id:5, name:"Yokuş",         len:420, halfWidth:3.5, rockStep:6, bridges:[[120,145],[300,330]],    cxAmp:1.2, hyAmp:1.3, reward:200 },
  { id:6, name:"Sisli Vadi",    len:460, halfWidth:3.2, rockStep:5, bridges:[[200,230]],              cxAmp:1.2, hyAmp:1.2, reward:250 },
  { id:7, name:"İkiz Köprü",    len:500, halfWidth:3.0, rockStep:5, bridges:[[100,125],[380,410]],    cxAmp:1.3, hyAmp:1.2, reward:300 },
  { id:8, name:"Sarp",          len:540, halfWidth:2.8, rockStep:4, bridges:[[150,175],[420,445]],    cxAmp:1.4, hyAmp:1.4, reward:360 },
  { id:9, name:"Uçurum",        len:580, halfWidth:2.6, rockStep:4, bridges:[[220,245]],              cxAmp:1.4, hyAmp:1.3, reward:420 },
  { id:10,name:"Zirve",         len:650, halfWidth:2.4, rockStep:3, bridges:[[120,145],[350,375],[540,565]], cxAmp:1.5, hyAmp:1.5, reward:500 },
];

// Faz 2'de garajda kullanılacak yükseltme tanımları.
// Şimdilik sadece iskelet — araç fizik değerlerine çarpan olarak uygulanacak.
export const UPGRADES = {
  engine:   { name:"Motor",      maxLevel:5, baseCost:100, costMult:1.6, effectPerLevel:0.08, desc:"Maksimum hız ve ivme" },
  grip:     { name:"Lastik",     maxLevel:5, baseCost:120, costMult:1.6, effectPerLevel:0.10, desc:"Tutuş ve yol tutuşu" },
  armor:    { name:"Şasi",       maxLevel:5, baseCost:150, costMult:1.7, effectPerLevel:0.15, desc:"Hasar dayanıklılığı" },
  steering: { name:"Direksiyon", maxLevel:5, baseCost:80,  costMult:1.5, effectPerLevel:0.10, desc:"Dönüş tepkisi" },
};