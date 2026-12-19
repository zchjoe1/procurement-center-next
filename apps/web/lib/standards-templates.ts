/**
 * 标准识别模板（材料 → 化学成分/粒度列序）。2026-12-04 由 data/standards-templates.json
 * 转为模块常量：原 json 在 data/ 下，被 .gitignore 与 .dockerignore 的 data 通配规则排除，
 * CI 与生产镜像里都没有 → 模板对齐静默退化（不重排列序、不补缺列占位）。
 * 静态内容直接进 bundle，本地/CI/生产零差异。
 */
export type StdTemplate = { chem_cols?: string[]; particle_cols?: string[] }

export const STD_TEMPLATES = {
  "B201": {
    "standard_no": "Q/DGS B 201-2025",
    "material": "大理石",
    "chem_cols": [
      "CaCO3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-80目",
      "-170目"
    ]
  },
  "B202": {
    "standard_no": "Q/DGS B 202-2025",
    "material": "白云石",
    "chem_cols": [
      "CaCO3",
      "MgCO3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B203": {
    "standard_no": "Q/DGS B 203-2025",
    "material": "白泥",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-200目"
    ]
  },
  "B204": {
    "standard_no": "Q/DGS B 204-2025",
    "material": "钾长石",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O+Na2O",
      "K2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-60目",
      "-170目"
    ]
  },
  "B205": {
    "standard_no": "Q/DGS B 205-2025",
    "material": "天然云母",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O+Na2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-10目",
      "-20目",
      "-100目"
    ]
  },
  "B206": {
    "standard_no": "Q/DGS B 206-2025",
    "material": "合成云母",
    "chem_cols": [
      "SiO2",
      "MgO",
      "Al2O3",
      "F",
      "K2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-20目",
      "-30目",
      "-40目"
    ]
  },
  "B207": {
    "standard_no": "Q/DGS B 207-2025",
    "material": "煅烧云母（国产）",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O+Na2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-270目"
    ]
  },
  "B208": {
    "standard_no": "Q/DGS B 208-2025",
    "material": "铝矾土",
    "chem_cols": [
      "Al2O3",
      "Fe2O3",
      "SiO2",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-80目",
      "-100目",
      "-200目"
    ]
  },
  "B209": {
    "standard_no": "Q/DGS B 209-2025",
    "material": "石英",
    "chem_cols": [
      "SiO2",
      "S",
      "P"
    ],
    "particle_cols": [
      "-80目",
      "-200目"
    ]
  },
  "B210": {
    "standard_no": "Q/DGS B 210-2025",
    "material": "锆英砂",
    "chem_cols": [
      "ZrO2",
      "SiO2",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-170目"
    ]
  },
  "B211": {
    "standard_no": "Q/DGS B 211-2025",
    "material": "海泡石",
    "chem_cols": [
      "MgO",
      "SiO2",
      "S",
      "P"
    ],
    "particle_cols": [
      "-80目",
      "-100目"
    ]
  },
  "B212": {
    "standard_no": "Q/DGS B 212-2025",
    "material": "镁砂",
    "chem_cols": [
      "MgO",
      "SiO2",
      "Fe2O3",
      "CaO",
      "C",
      "S",
      "P",
      "镁砂烧损"
    ],
    "particle_cols": [
      "-20目",
      "-60目",
      "-200目"
    ]
  },
  "B213": {
    "standard_no": "Q/DGS B 213-2025",
    "material": "电熔镁砂",
    "chem_cols": [
      "MgO",
      "SiO2",
      "Fe2O3",
      "CaO",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B214": {
    "standard_no": "Q/DGS B 214-2025",
    "material": "萤石",
    "chem_cols": [
      "CaF2",
      "SiO2",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B215": {
    "standard_no": "Q/DGS B 215-2025",
    "material": "锰矿",
    "chem_cols": [
      "∑Mn",
      "SiO2",
      "Fe2O3",
      "Pb",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-200目"
    ]
  },
  "B216": {
    "standard_no": "Q/DGS B 216-2025",
    "material": "菱苦土",
    "chem_cols": [
      "MgCO3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B217": {
    "standard_no": "Q/DGS B 217-2025",
    "material": "天然硅灰石",
    "chem_cols": [
      "CaO",
      "SiO2",
      "MgO",
      "Al2O3",
      "Fe2O3",
      "S",
      "P",
      "C"
    ],
    "particle_cols": [
      "-40目",
      "-100目"
    ]
  },
  "B218": {
    "standard_no": "Q/DGS B 218-2025",
    "material": "人造硅灰石",
    "chem_cols": [
      "CaO",
      "SiO2",
      "MgO",
      "Al2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-100目"
    ]
  },
  "B219": {
    "standard_no": "Q/DGS B 219-2025",
    "material": "硅泥",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "Fe2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-50目",
      "-60目",
      "-200目"
    ]
  },
  "B220": {
    "standard_no": "Q/DGS B 220-2025",
    "material": "滑石粉",
    "chem_cols": [
      "SiO2",
      "MgO",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-100目",
      "-200目"
    ]
  },
  "B221": {
    "standard_no": "Q/DGS B 221-2025",
    "material": "白土",
    "chem_cols": [
      "SiO2",
      "MgO",
      "CaO",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-60目"
    ]
  },
  "B222": {
    "standard_no": "Q/DGS B 222-2025",
    "material": "粘土",
    "chem_cols": [
      "Fe2O3",
      "Al2O3",
      "SiO2",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B223": {
    "standard_no": "Q/DGS B 223-2025",
    "material": "伊利石",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-100目",
      "-170目"
    ]
  },
  "B224": {
    "standard_no": "Q/DGS B 224-2025",
    "material": "干药粉（431）",
    "chem_cols": [
      "MnO",
      "SiO2",
      "MgO",
      "CaO",
      "Al203",
      "C",
      "FeO",
      "S",
      "P"
    ],
    "particle_cols": [
      "-20目",
      "-30目",
      "-100目"
    ]
  },
  "B225": {
    "standard_no": "Q/DGS B 225-2025",
    "material": "FA",
    "chem_cols": [
      "CaF2",
      "SiO2",
      "MgO",
      "Al2O3",
      "Fe2O3",
      "S",
      "P",
      "TiO2"
    ],
    "particle_cols": [
      "-30目",
      "-100目"
    ]
  },
  "B226": {
    "standard_no": "Q/DGS B 226-2014",
    "material": "白刚玉粉",
    "chem_cols": [
      "Al2O3",
      "SiO2",
      "Fe2O3",
      "Na2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-100目",
      "-200目"
    ]
  },
  "B227": {
    "standard_no": "Q/DGS B 227-2018",
    "material": "绢云母",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O+Na2O",
      "S",
      "P",
      "H2O"
    ],
    "particle_cols": [
      "-80目",
      "-260目"
    ]
  },
  "B229": {
    "standard_no": "Q/DGS B 229-2020",
    "material": "钠长石",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "K2O+Na2O",
      "Na2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B230": {
    "standard_no": "Q/DGS B 230-2024",
    "material": "电熔莫来石",
    "chem_cols": [
      "SiO2",
      "Al2O3",
      "Fe2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-120目"
    ]
  },
  "B301": {
    "standard_no": "Q/DGS B 301-2025",
    "material": "钛铁矿",
    "chem_cols": [
      "TiO2",
      "Fe3O4",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B302": {
    "standard_no": "Q/DGS B 302-2025",
    "material": "还原钛铁矿",
    "chem_cols": [
      "FeO",
      "TiO2",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-200目"
    ]
  },
  "B303": {
    "standard_no": "Q/DGS B 303-2025",
    "material": "人造金红石",
    "chem_cols": [
      "TiO2",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B304": {
    "standard_no": "Q/DGS B 304-2025",
    "material": "天然金红石",
    "chem_cols": [
      "TiO2",
      "C",
      "S",
      "P",
      "SnO2"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B305": {
    "standard_no": "Q/DGS B 305-2025",
    "material": "高钛渣",
    "chem_cols": [
      "TiO2",
      "MnO2",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B306": {
    "standard_no": "Q/DGS B 306-2025",
    "material": "铁砂",
    "chem_cols": [
      "∑Fe",
      "Fe3O4",
      "SiO2",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B401": {
    "standard_no": "Q/DGS B 401-2025",
    "material": "电解锰",
    "chem_cols": [
      "Mn",
      "C",
      "Se+Si+Fe",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B402": {
    "standard_no": "Q/DGS B 402-2025",
    "material": "金属锰",
    "chem_cols": [
      "Mn",
      "Fe",
      "Si",
      "C",
      "Ni",
      "Cu",
      "Al+Ca+Mg",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B403": {
    "standard_no": "Q/DGS B 403-2025",
    "material": "金属铬",
    "chem_cols": [
      "Cr",
      "C",
      "Si",
      "Fe",
      "Al",
      "Cu",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B404": {
    "standard_no": "Q/DGS B 404-2025",
    "material": "金属钛",
    "chem_cols": [
      "Ti",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-60目",
      "-120目"
    ]
  },
  "B405": {
    "standard_no": "Q/DGS B 405-2025",
    "material": "低碳锰铁",
    "chem_cols": [
      "Mn",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-170目"
    ]
  },
  "B406": {
    "standard_no": "Q/DGS B 406-2025",
    "material": "中碳锰铁",
    "chem_cols": [
      "Mn",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-170目"
    ]
  },
  "B407": {
    "standard_no": "Q/DGS B 407-2025",
    "material": "高碳锰铁",
    "chem_cols": [
      "Mn",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-100目",
      "-170目",
      "-180目"
    ]
  },
  "B408": {
    "standard_no": "Q/DGS B 408-2025",
    "material": "喷雾硅铁",
    "chem_cols": [
      "Mn",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-200目"
    ]
  },
  "B409": {
    "standard_no": "Q/DGS B 409-2025",
    "material": "75硅铁",
    "chem_cols": [
      "Si",
      "C",
      "Al",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B410": {
    "standard_no": "Q/DGS B 410-2025",
    "material": "高碳铬铁",
    "chem_cols": [
      "Cr",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B411": {
    "standard_no": "Q/DGS B 411-2025",
    "material": "微碳铬铁",
    "chem_cols": [
      "Cr",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B412": {
    "standard_no": "Q/DGS B 412-2025",
    "material": "氮化铬铁",
    "chem_cols": [
      "Cr",
      "N",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B413": {
    "standard_no": "Q/DGS B 413-2025",
    "material": "锰硅合金",
    "chem_cols": [
      "Mn",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-170目",
      "-200目"
    ]
  },
  "B414": {
    "standard_no": "Q/DGS B 414-2025",
    "material": "低铝钛铁",
    "chem_cols": [
      "Ti",
      "Al",
      "Si",
      "Mn",
      "Cu",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B415": {
    "standard_no": "Q/DGS B 415-2025",
    "material": "钛铁",
    "chem_cols": [
      "Ti",
      "Al",
      "Si",
      "Mn",
      "Cu",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B416": {
    "standard_no": "Q/DGS B 416-2025",
    "material": "钼铁",
    "chem_cols": [
      "Mo",
      "Sb",
      "Si",
      "Mn",
      "Cu",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B417": {
    "standard_no": "Q/DGS B 417-2025",
    "material": "钒铁",
    "chem_cols": [
      "V",
      "Al",
      "Si",
      "Mn",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B418": {
    "standard_no": "Q/DGS B 418-2025",
    "material": "铌铁",
    "chem_cols": [
      "Nb",
      "Si",
      "Al",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B419": {
    "standard_no": "Q/DGS B 419-2025",
    "material": "硼铁",
    "chem_cols": [
      "B",
      "Al",
      "Si",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B420": {
    "standard_no": "Q/DGS B 420-2025",
    "material": "铝铁",
    "chem_cols": [
      "Al",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-170目"
    ]
  },
  "B421": {
    "standard_no": "Q/DGS B 421-2025",
    "material": "镍粉",
    "chem_cols": [
      "Ni",
      "Co",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目",
      "-60目",
      "-170目"
    ]
  },
  "B422": {
    "standard_no": "Q/DGS B 422-2025",
    "material": "钼粉",
    "chem_cols": [
      "Mo",
      "C",
      "P",
      "O"
    ],
    "particle_cols": [
      "-60目"
    ]
  },
  "B423": {
    "standard_no": "Q/DGS B 423-2025",
    "material": "钨粉",
    "chem_cols": [
      "W",
      "C",
      "S",
      "P",
      "O"
    ],
    "particle_cols": [
      "-100目"
    ]
  },
  "B424": {
    "standard_no": "Q/DGS B 424-2025",
    "material": "铌粉",
    "chem_cols": [
      "Nb",
      "Si",
      "C",
      "N",
      "W",
      "O"
    ],
    "particle_cols": [
      "-40目",
      "-170目"
    ]
  },
  "B425": {
    "standard_no": "Q/DGS B 425-2025",
    "material": "铜粉",
    "chem_cols": [
      "Cu"
    ],
    "particle_cols": [
      "-40目",
      "-60目",
      "-170目"
    ]
  },
  "B426": {
    "standard_no": "Q/DGS B 426-2025",
    "material": "铝粉",
    "chem_cols": [
      "Al"
    ],
    "particle_cols": [
      "-60目",
      "-170目"
    ]
  },
  "B427": {
    "standard_no": "Q/DGS B 427-2025",
    "material": "镁粉",
    "chem_cols": [
      "活性镁",
      "Fe",
      "Cl",
      "H2O",
      "盐酸不溶物"
    ],
    "particle_cols": [
      "-60目"
    ]
  },
  "B428": {
    "standard_no": "Q/DGS B 428-2025",
    "material": "脱脂铝银粉",
    "chem_cols": [
      "Al"
    ],
    "particle_cols": [
      "-60目",
      "-120目"
    ]
  },
  "B429": {
    "standard_no": "Q/DGS B 429-2025",
    "material": "还原铁粉",
    "chem_cols": [
      "∑Fe",
      "Mn",
      "Si",
      "C",
      "S",
      "P",
      "氢损"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B430": {
    "standard_no": "Q/DGS B 430-2025",
    "material": "雾化铁粉",
    "chem_cols": [
      "∑Fe",
      "Mn",
      "C",
      "Si",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B431": {
    "standard_no": "Q/DGS B 431-2025",
    "material": "稀土硅铁合金",
    "chem_cols": [
      "Re",
      "Si",
      "Mn",
      "Ca",
      "Ti",
      "Fe"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B432": {
    "standard_no": "Q/DGS B 432-2025",
    "material": "稀土硅镁铁合金",
    "chem_cols": [
      "Re",
      "Mg",
      "Si",
      "Mn",
      "Ca",
      "Ti",
      "Fe"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B433": {
    "standard_no": "Q/DGS B 433-2025",
    "material": "铸造碳化钨",
    "chem_cols": [
      "W",
      "C",
      "Fe",
      "Cr",
      "V",
      "Si"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-60目"
    ]
  },
  "B434": {
    "standard_no": "Q/DGS B 434-2025",
    "material": "锰铁浓粉",
    "chem_cols": [
      "Mn",
      "C",
      "Si",
      "S",
      "P"
    ],
    "particle_cols": [
      "-40目"
    ]
  },
  "B435": {
    "standard_no": "Q/DGS B 435-2025",
    "material": "金属钴粉",
    "chem_cols": [
      "Co",
      "Ni",
      "C"
    ],
    "particle_cols": [
      "-40目"
    ]
  },
  "B436": {
    "standard_no": "Q/DGS B 436-2025",
    "material": "铝镁合金",
    "chem_cols": [
      "Al"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B437": {
    "standard_no": "Q/DGS B 437-2025",
    "material": "磷铁",
    "chem_cols": [
      "Mn",
      "C",
      "Si",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B501": {
    "standard_no": "Q/DGS B 501-2025",
    "material": "钛白粉",
    "chem_cols": [
      "TiO2",
      "SiO2",
      "Fe2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-200目"
    ]
  },
  "B502": {
    "standard_no": "Q/DGS B 502-2025",
    "material": "硅微粉",
    "chem_cols": [
      "SiO2",
      "Fe2O3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-170目",
      "-270目"
    ]
  },
  "B503": {
    "standard_no": "Q/DGS B 503-2025",
    "material": "工业氧化镁",
    "chem_cols": [
      "MgO",
      "CaO",
      "盐酸不溶物",
      "SO4"
    ],
    "particle_cols": []
  },
  "B504": {
    "standard_no": "Q/DGS B 504-2025",
    "material": "氧化铝",
    "chem_cols": [
      "Al2O3",
      "SiO2",
      "Fe2O3",
      "Na2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-80目"
    ]
  },
  "B505": {
    "standard_no": "Q/DGS B 505-2025",
    "material": "煅烧α型氧化铝",
    "chem_cols": [
      "Al2O3",
      "SiO2",
      "Fe2O3",
      "Na2O",
      "S",
      "P"
    ],
    "particle_cols": []
  },
  "B506": {
    "standard_no": "Q/DGS B 506-2025",
    "material": "碳酸钙",
    "chem_cols": [
      "CaCO3"
    ],
    "particle_cols": []
  },
  "B507": {
    "standard_no": "Q/DGS B 507-2025",
    "material": "碳酸钡",
    "chem_cols": [
      "BaCO3",
      "SO4",
      "水分"
    ],
    "particle_cols": [
      "-40目"
    ]
  },
  "B508": {
    "standard_no": "Q/DGS B 508-2025",
    "material": "碳酸钾",
    "chem_cols": [
      "K2CO3",
      "KCl",
      "P",
      "Fe",
      "硫化物"
    ],
    "particle_cols": [
      "-40目"
    ]
  },
  "B509": {
    "standard_no": "Q/DGS B 509-2025",
    "material": "碳酸锂",
    "chem_cols": [
      "Li2CO3",
      "Na2O",
      "CaO",
      "Fe2O3",
      "H2O",
      "酸不溶物"
    ],
    "particle_cols": [
      "-40目"
    ]
  },
  "B510": {
    "standard_no": "Q/DGS B 510-2025",
    "material": "纯碱",
    "chem_cols": [
      "Na2CO3",
      "NaCl",
      "水不溶物"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B511": {
    "standard_no": "Q/DGS B 511-2025",
    "material": "冰晶粉(石）",
    "chem_cols": [
      "F",
      "Al",
      "Na",
      "SiO2",
      "Fe2O3",
      "CaO",
      "SO4"
    ],
    "particle_cols": []
  },
  "B512": {
    "standard_no": "Q/DGS B 512-2025",
    "material": "氟硅酸钾",
    "chem_cols": [
      "K2SiF6",
      "Pb",
      "SiO4"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B513": {
    "standard_no": "Q/DGS B 513-2025",
    "material": "氟化稀土",
    "chem_cols": [
      "REO",
      "CeO2/REO",
      "F",
      "水分"
    ],
    "particle_cols": [
      "-120目"
    ]
  },
  "B514": {
    "standard_no": "Q/DGS B 514-2025",
    "material": "鳞片石墨",
    "chem_cols": [
      "固定碳",
      "S",
      "失重率"
    ],
    "particle_cols": [
      "-100目",
      "-200目"
    ]
  },
  "B515": {
    "standard_no": "Q/DGS B 515-2025",
    "material": "电极石墨",
    "chem_cols": [
      "固定碳",
      "S",
      "灰分",
      "失重率"
    ],
    "particle_cols": [
      "-60目",
      "-100目"
    ]
  },
  "B516": {
    "standard_no": "Q/DGS B 516-2025",
    "material": "胶体石墨",
    "chem_cols": [
      "固定碳",
      "S",
      "灰分",
      "失重率"
    ],
    "particle_cols": [
      "-200目"
    ]
  },
  "B517": {
    "standard_no": "Q/DGS B 517-2025",
    "material": "泥状石墨",
    "chem_cols": [
      "固定碳",
      "S",
      "灰分",
      "失重率"
    ],
    "particle_cols": [
      "-100目"
    ]
  },
  "B518": {
    "standard_no": "Q/DGS B 518-2025",
    "material": "无定型石墨",
    "chem_cols": [
      "固定碳",
      "S",
      "挥发物",
      "失重率"
    ],
    "particle_cols": [
      "-200目"
    ]
  },
  "B519": {
    "standard_no": "Q/DGS B 519-2025",
    "material": "氧化铬绿",
    "chem_cols": [
      "Cr2O3",
      "可溶性铬",
      "水溶物"
    ],
    "particle_cols": [
      "-60目"
    ]
  },
  "B520": {
    "standard_no": "Q/DGS B 520-2025",
    "material": "氧化铁红",
    "chem_cols": [
      "Fe2O3",
      "S",
      "水溶物",
      "吸油量",
      "相对着色力"
    ],
    "particle_cols": [
      "-60目"
    ]
  },
  "B521": {
    "standard_no": "Q/DGS B 521-2013",
    "material": "氧化铋",
    "chem_cols": [
      "Bi2O3"
    ],
    "particle_cols": [
      "-60目"
    ]
  },
  "B522": {
    "standard_no": "Q/DGS B 522-2025",
    "material": "电解二氧化锰",
    "chem_cols": [
      "MnO2",
      "H2O",
      "SO4"
    ],
    "particle_cols": [
      "-30目",
      "-100目",
      "-270目"
    ]
  },
  "B523": {
    "standard_no": "Q/DGS B 523-2025",
    "material": "电熔钛酸钙",
    "chem_cols": [
      "TiO2",
      "CaO",
      "MgO+Fe2O3+Al2O3",
      "C",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目",
      "-170目"
    ]
  },
  "B524": {
    "standard_no": "Q/DGS B 524-2025",
    "material": "钛酸钾",
    "chem_cols": [
      "TiO2",
      "K2O",
      "S",
      "P"
    ],
    "particle_cols": [
      "-60目",
      "-170目"
    ]
  },
  "B525": {
    "standard_no": "Q/DGS B 525-2025",
    "material": "海藻酸钠",
    "chem_cols": [
      "Na2O",
      "P",
      "失重率",
      "灰分",
      "PH",
      "值"
    ],
    "particle_cols": [
      "-100目",
      "-140目"
    ]
  },
  "B526": {
    "standard_no": "Q/DGS B 526-2025",
    "material": "海藻酸钾",
    "chem_cols": [
      "K2O",
      "P",
      "失重率",
      "灰分",
      "PH",
      "值"
    ],
    "particle_cols": [
      "-100目",
      "-140目"
    ]
  },
  "B527": {
    "standard_no": "Q/DGS B 527-2025",
    "material": "海藻酸钙",
    "chem_cols": [
      "CaO",
      "P",
      "失重率",
      "灰分",
      "PH",
      "值"
    ],
    "particle_cols": [
      "-100目",
      "-140目"
    ]
  },
  "B528": {
    "standard_no": "Q/DGS B 528-2025",
    "material": "CMC",
    "chem_cols": [
      "CMC",
      "失重率",
      "代替度"
    ],
    "particle_cols": [
      "-60目",
      "-80目"
    ]
  },
  "B529": {
    "standard_no": "Q/DGS B 529-2025",
    "material": "微晶纤维",
    "chem_cols": [
      "α纤维",
      "灰分",
      "Cl"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B530": {
    "standard_no": "Q/DGS B 530-2025",
    "material": "玉米淀粉",
    "chem_cols": [
      "目测。"
    ],
    "particle_cols": []
  },
  "B531": {
    "standard_no": "Q/DGS B 531-2025",
    "material": "木粉",
    "chem_cols": [
      "目测。"
    ],
    "particle_cols": []
  },
  "B532": {
    "standard_no": "Q/DGS B 532-2025",
    "material": "竹粉",
    "chem_cols": [],
    "particle_cols": []
  },
  "B533": {
    "standard_no": "Q/DGS B 533-2025",
    "material": "沥青焦",
    "chem_cols": [
      "C",
      "S",
      "水分",
      "灰分",
      "挥发物"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B534": {
    "standard_no": "Q/DGS B 534-2025",
    "material": "钠水玻璃",
    "chem_cols": [
      "名称",
      "2.8（M）46°Be′",
      "3.0（M）",
      "3.3（M）",
      "2.9（M）固体水玻璃"
    ],
    "particle_cols": []
  },
  "B535": {
    "standard_no": "Q/DGS B 535-2025",
    "material": "钾水玻璃",
    "chem_cols": [
      "模数（M）",
      "波美浓度（Be′）",
      "SiO2",
      "K2O"
    ],
    "particle_cols": []
  },
  "B536": {
    "standard_no": "Q/DGS B 536-2025",
    "material": "钾钠水玻璃",
    "chem_cols": [
      "模数（M）",
      "2.30-2.50"
    ],
    "particle_cols": []
  },
  "B537": {
    "standard_no": "Q/DGS B 537-2025",
    "material": "钾钠固体水玻璃",
    "chem_cols": [
      "SiO2（参考值）",
      "Na2O",
      "K2O",
      "Cl"
    ],
    "particle_cols": []
  },
  "B538": {
    "standard_no": "Q/DGS B 538-2025",
    "material": "轻质氧化镁",
    "chem_cols": [
      "MgO",
      "CaO",
      "盐酸不溶物",
      "SO42-",
      "堆积密度（g/ml）",
      "灼烧失重",
      "Fe"
    ],
    "particle_cols": [
      "-80目"
    ]
  },
  "B539": {
    "standard_no": "Q/DGS B 539-2025",
    "material": "硫酸钡",
    "chem_cols": [
      "表2",
      "%"
    ],
    "particle_cols": []
  },
  "B540": {
    "standard_no": "Q/DGS B 540-2025",
    "material": "氧化钼",
    "chem_cols": [
      "MoO3",
      "S",
      "P"
    ],
    "particle_cols": [
      "-30目",
      "-40目"
    ]
  },
  "B541": {
    "standard_no": "Q/DGS B 541-2025",
    "material": "氟化锂",
    "chem_cols": [
      "LiF",
      "SiO2",
      "Fe2O3",
      "SO4"
    ],
    "particle_cols": [
      "-100目"
    ]
  },
  "B542": {
    "standard_no": "Q/DGS B 542-2025",
    "material": "一氧化锰",
    "chem_cols": [
      "MnO",
      "Fe",
      "HCl"
    ],
    "particle_cols": [
      "-60目",
      "-200目"
    ]
  },
  "B601": {
    "standard_no": "Q/DGS B 601-2025",
    "material": "3.3 盘条椭圆度",
    "chem_cols": [],
    "particle_cols": []
  },
  "B602": {
    "standard_no": "Q/DGS B 602-2025",
    "material": "焊条用不锈钢丝",
    "chem_cols": [],
    "particle_cols": []
  },
  "B603": {
    "standard_no": "Q/DGS B 603-2025",
    "material": "附录 A",
    "chem_cols": [],
    "particle_cols": []
  },
  "B604": {
    "standard_no": "Q/DGS B 604-2025",
    "material": "焊条用铜及铜合金线材",
    "chem_cols": [
      "牌号",
      "Cu",
      "Bi+Pb+S+P+O"
    ],
    "particle_cols": []
  },
  "B605": {
    "standard_no": "Q/DGS B 605-2025",
    "material": "硫酸",
    "chem_cols": [
      "2.3",
      "比重：1.84g/cm3。"
    ],
    "particle_cols": []
  },
  "B606": {
    "standard_no": "Q/DGS B 606-2025",
    "material": "高锰酸钾",
    "chem_cols": [
      "KMnO4"
    ],
    "particle_cols": []
  }
} as Record<string, StdTemplate>
