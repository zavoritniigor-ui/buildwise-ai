/**
 * Interface languages: Ukrainian, Russian, French and English.
 *
 * Interface strings live here, typed so every language must define every
 * message. Texts from the knowledge base (labels, rules, notes) are translated
 * in data/i18n/*.yaml and reach the app through the snapshot; English is their
 * source and the fallback.
 */
import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from "react";
import { KNOWLEDGE, type Knowledge } from "./knowledge";

export const LANGUAGES = [
  { code: "uk", name: "Українська" },
  { code: "ru", name: "Русский" },
  { code: "fr", name: "Français" },
  { code: "en", name: "English" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

const en = {
  tagline: "Plan your renovation room by room",
  language: "Language",
  house: "House",
  chooseRoom: "Choose a room",
  chooseSurface: "Click the floor, the walls, the shower or anything in the room",
  back: "Back to the house",
  close: "Close",
  rooms: {
    living: "Living room",
    kitchen: "Kitchen",
    bedroom: "Bedroom",
    hallway: "Hallway",
    bathroom: "Bathroom",
  },
  surfaces: { floor: "Floor", walls: "Walls", shower: "Shower", ceiling: "Ceiling" },
  roles: {
    structure: "Structure",
    substrate: "Base layer",
    insulation: "Insulation",
    underlayment: "Underlayment",
    membrane: "Membrane",
    drain: "Drain",
    mortar: "Mortar",
    covering: "Covering",
    grout: "Grout",
    finish: "Finish",
  },
  buildup: "Proposed build-up",
  buildupNote: "Layers from the finished surface down to the structure.",
  noBuildup: "No build-up is defined for this surface yet.",
  units: { kg: "kg", m2: "m²", m: "m", L: "L", pcs: "pcs" },
  perArea: "per m²",
  perMetre: "per m of joint",
  perEach: "per surface",
  forArea: (area: string) => `for ${area} m²`,
  forLength: (length: string) => `for ${length} m of joint`,
  packageKind: {
    bag: "bag",
    roll: "roll",
    box: "box",
    pail: "pail",
    can: "can",
    sheet: "sheet",
    coil: "coil",
    length: "length",
  },
  packages: (n: number, kind: string, size: string) => `${n} × ${kind} of ${size}`,
  waste: (percent: string) => `includes ${percent}% for cuts`,
  basis: { manufacturer: "manufacturer data", geometry: "from the surface", estimate: "estimate" },
  collect: "Collect purchase",
  purchaseTitle: "Shopping list",
  purchaseNote:
    "Each button opens the store's own search; price and stock are shown there. Quantities include the cut allowance; estimates will be replaced by manufacturer data.",
  hidePurchase: "Hide list",
  findIn: (name: string) => `Find ${name} in stores`,
  copyList: "Copy the list",
  listCopied: "List copied",
  copyEverything: "Copy everything for this part of the house",
  page: (n: number) => `p. ${n}`,
  area: (m2: string) => `${m2} m²`,
  wallsNote: "Wall area from floor to ceiling, less the doors, windows and passages.",
  categories: {
    cabinetry: "Cabinetry",
    plumbing: "Plumbing",
    electrical: "Electrical",
    lighting: "Lighting",
    heating: "Heating",
    ventilation: "Ventilation",
    door: "Doors",
    window: "Windows",
    hardware: "Hardware and accessories",
    trim: "Trim",
    framing: "Framing and lumber",
    insulation: "Insulation",
    membrane: "Membranes and sealing",
    roofing: "Roofing",
    cladding: "Cladding and flashing",
    decking: "Decks and railings",
    concrete: "Concrete",
    drainage: "Drainage",
    tile: "Tile",
  },
  showPipes: "Show pipes",
  plumbingNote:
    "Pipe sizes, slopes, trap arms, venting and support spacing are checked against the",
  codeOk: "The plumbing complies with the Quebec plumbing code.",
  codeBreaches: (n: number) => `The plumbing breaks the code in ${n} place(s).`,
  ventilationTitle: "Exhaust ventilation",
  ventCodeOk: "The exhaust fan and its duct meet the Quebec building code.",
  ventCodeBreaches: (rules: string) => `The fan breaks the Quebec building code: ${rules}.`,
  lightCodeOk:
    "Every room has a switched light and the entrance an outdoor light, as the Quebec building code requires.",
  lightCodeBreaches: (rules: string) => `The lighting breaks the Quebec building code: ${rules}.`,
  buildingCodeNote: "Checked against the Quebec Construction Code, Chapter I Building:",
  productsTitle: "Products",
  calculator: "Room calculator",
  roomType: "Room type",
  roomTypes: { dry: "Dry room", kitchen: "Kitchen", bathroom: "Bathroom", basement: "Basement" },
  lengthM: "Length, m",
  widthM: "Width, m",
  heightM: "Height, m",
  doorsN: "Doors",
  windowsN: "Windows",
  calcAreas: (floor: string, walls: string, ceiling: string) =>
    `Floor ${floor} m² · walls ${walls} m² · ceiling ${ceiling} m²`,
  openingsNote: "Doors are counted at 0.76 × 2.03 m and windows at 1.2 × 1.2 m.",
  trimTitle: "Trim",
  electricalTitle: "Electrical rough-in",
  electricalNote:
    "Estimate: a receptacle for every 3.6 m of wall, a switch per door, a ceiling light per 15 m², a box per device; cable for a loop round the room, a drop to each device and a 5 m run to the panel. Have it checked against the Quebec electrical code by your electrician.",
  plumbingCalcTitle: "Plumbing rough-in",
  plumbingCalcNote:
    "Estimate scaled from the example bathroom, which passes the Quebec plumbing code: pipe and supports by the room's perimeter, fixture fittings as they are.",
  technology: "Technology",
  surfaceMaterials: "Materials for the surfaces",
  fixturesTitle: "Fixtures, devices, doors and windows",
  houseList: "House shopping list",
  roomList: "Room shopping list",
  inventoryNote:
    "Counted from the model: each fixture, device, door and window, and baseboard and cabinets by the metre. Each button opens the store's own search.",
  pieces: (n: string) => `${n} pcs`,
  metres: (n: string) => `${n} m`,
  feet: (n: string) => `${n} ft`,
  itemSize: (dims: string) => `Size in the model: ${dims} cm`,
  beforeBuying: "Before buying",
  storesTitle: "Find it in stores",
  storesNote: "Each button opens the store's own search; price and stock are shown there.",
  nextStep: "Layers and materials per square metre will appear here in the next step.",
  dataNote: "Manufacturer facts are still awaiting review by a person.",
  areasButton: "What are we renovating?",
  areasIntro:
    "Choose a part of the house to see who may do the work, the permit question in Montreal and the rules that apply.",
  allAreas: "All parts of the house",
  areasSearch: "Find: shower, deck, insulation…",
  areasNoMatch:
    "Nothing found. Try another word, or clear the search to see every part of the house.",
  builtWhen: "When was the house built?",
  houseAges: { unknown: "Not sure", before1990: "Before 1990", after1990: "1990 or later" },
  owner: {
    yes: "You may do it yourself",
    partly: "Some of it needs a licensed contractor",
    no: "Licensed contractor only",
  },
  factKinds: {
    who: "Who does the work",
    permit: "Permit",
    code: "Building code",
    hazard: "Before you start",
    grant: "Grants",
  },
  planIn3D: "Plan it in 3D",
  checksTitle: "What the app checks",
  needTitle: "What you'll need",
  buildupsTitle: "How the surfaces are built",
  estimateIntro: "Type the size of the surface to see what it needs.",
  estimateArea: "Area, m²",
  estimatePerimeter: "Length along the floor, m",
  estimateAreaFt: "Area, ft²",
  estimatePerimeterFt: "Length along the floor, ft",
  feetShort: "ft",
  unitsLabel: "Units",
  unitsNames: { metric: "Metres", imperial: "Feet" },
  areaTotalTitle: "Everything for this part of the house",
  houseListTitle: "Your list for the whole house",
  houseListIntro: "What you sized or counted in each part of the house, gathered in one place.",
  copyHouseList: "Copy the whole list",
  houseTotalTitle: "All together",
  shareHouseList: "Send the list",
  printHouseList: "Print the list",
  inYourList: "In your list",
  itemsTitle: "Items to buy",
  itemCountIntro: "Enter how many you need of each, and your list collects them below.",
  itemCountLabel: (name: string) => `How many: ${name}`,
  pagesReadOn: (date: string) => `Official pages read on ${date}.`,
  itemListTitle: "Your list",
  clearArea: "Clear what I entered here",
  clearHouse: "Clear the whole list",
  clearHouseConfirm: "Yes, clear every part of the house",
  keepHouse: "Keep it",
  inDevelopment: "The material planner for this part of the house is in development.",
  areasNote:
    "Gathered from the linked official pages and not yet checked by a person; check the source before relying on it.",
};

export type Messages = typeof en;

const uk: Messages = {
  tagline: "Плануйте ремонт кімната за кімнатою",
  language: "Мова",
  house: "Будинок",
  chooseRoom: "Оберіть кімнату",
  chooseSurface: "Клацніть підлогу, стіни, душову чи будь-що в кімнаті",
  back: "До будинку",
  close: "Закрити",
  rooms: {
    living: "Вітальня",
    kitchen: "Кухня",
    bedroom: "Спальня",
    hallway: "Коридор",
    bathroom: "Ванна кімната",
  },
  surfaces: { floor: "Підлога", walls: "Стіни", shower: "Душова", ceiling: "Стеля" },
  roles: {
    structure: "Основа",
    substrate: "Базовий шар",
    insulation: "Утеплення",
    underlayment: "Підкладка",
    membrane: "Мембрана",
    drain: "Трап",
    mortar: "Розчин",
    covering: "Покриття",
    grout: "Затирка",
    finish: "Оздоблення",
  },
  buildup: "Пропонований пиріг",
  buildupNote: "Шари від готової поверхні вниз до основи.",
  noBuildup: "Для цієї поверхні пиріг ще не задано.",
  units: { kg: "кг", m2: "м²", m: "м", L: "л", pcs: "шт." },
  perArea: "на 1 м²",
  perMetre: "на 1 м стику",
  perEach: "на поверхню",
  forArea: (area) => `на ${area} м²`,
  forLength: (length) => `на ${length} м стику`,
  packageKind: {
    bag: "мішок",
    roll: "рулон",
    box: "коробка",
    pail: "відро",
    can: "банка",
    sheet: "лист",
    coil: "бухта",
    length: "хлист",
  },
  packages: (n, kind, size) => `${n} × ${kind} ${size}`,
  waste: (percent) => `з запасом ${percent}% на підрізку`,
  basis: { manufacturer: "дані виробника", geometry: "з площі поверхні", estimate: "оцінка" },
  collect: "Зібрати закупи",
  purchaseTitle: "Список закупів",
  purchaseNote:
    "Кожна кнопка відкриває пошук на сайті магазину; ціну й наявність видно там. Кількості вже з запасом на підрізку; оцінки замінимо даними виробника.",
  hidePurchase: "Сховати список",
  findIn: (name) => `Знайти ${name} у магазинах`,
  copyList: "Скопіювати список",
  listCopied: "Список скопійовано",
  copyEverything: "Скопіювати все для цієї частини будинку",
  page: (n) => `с. ${n}`,
  area: (m2) => `${m2} м²`,
  wallsNote: "Площа стін від підлоги до стелі за вирахуванням дверей, вікон і прорізів.",
  categories: {
    cabinetry: "Шафи й стільниці",
    plumbing: "Сантехніка",
    electrical: "Електрика",
    lighting: "Освітлення",
    heating: "Опалення",
    ventilation: "Вентиляція",
    door: "Двері",
    window: "Вікна",
    hardware: "Фурнітура й аксесуари",
    trim: "Оздоблювальні елементи",
    framing: "Каркас і пиломатеріали",
    insulation: "Утеплення",
    membrane: "Мембрани й герметизація",
    roofing: "Покрівля",
    cladding: "Облицювання й відливи",
    decking: "Тераси й огорожі",
    concrete: "Бетон",
    drainage: "Водовідведення",
    tile: "Плитка",
  },
  showPipes: "Показати труби",
  plumbingNote:
    "Діаметри труб, ухили, сифонні відводи, вентиляцію й крок кріплень перевірено за документом",
  codeOk: "Сантехніка відповідає квебекському сантехнічному кодексу.",
  codeBreaches: (n) => `Сантехніка порушує кодекс у ${n} місцях.`,
  ventilationTitle: "Витяжна вентиляція",
  ventCodeOk: "Витяжка та її повітровід відповідають будівельному кодексу Квебеку.",
  ventCodeBreaches: (rules) => `Вентилятор порушує будівельний кодекс Квебеку: ${rules}.`,
  lightCodeOk:
    "Кожна кімната має світильник із вимикачем, а вхід — зовнішнє світло, як вимагає будівельний кодекс Квебеку.",
  lightCodeBreaches: (rules) => `Освітлення порушує будівельний кодекс Квебеку: ${rules}.`,
  buildingCodeNote: "Перевірено за Будівельним кодексом Квебеку, розділ I «Будівля»:",
  productsTitle: "Продукти",
  calculator: "Калькулятор кімнати",
  roomType: "Тип кімнати",
  roomTypes: {
    dry: "Суха кімната",
    kitchen: "Кухня",
    bathroom: "Ванна кімната",
    basement: "Підвал",
  },
  lengthM: "Довжина, м",
  widthM: "Ширина, м",
  heightM: "Висота, м",
  doorsN: "Дверей",
  windowsN: "Вікон",
  calcAreas: (floor, walls, ceiling) =>
    `Підлога ${floor} м² · стіни ${walls} м² · стеля ${ceiling} м²`,
  openingsNote: "Двері рахуються розміром 0,76 × 2,03 м, вікна — 1,2 × 1,2 м.",
  trimTitle: "Оздоблення",
  electricalTitle: "Електропроводка",
  electricalNote:
    "Оцінка: розетка на кожні 3,6 м стіни, вимикач на кожні двері, стельовий світильник на 15 м², коробка на кожен пристрій; кабель — кільце довкола кімнати, спуск до кожного пристрою й 5 м до щитка. Перевірте з електриком за електричним кодексом Квебеку.",
  plumbingCalcTitle: "Сантехнічне розведення",
  plumbingCalcNote:
    "Оцінка, масштабована з прикладу ванної, яка відповідає квебекському сантехнічному кодексу: труби й кріплення — за периметром кімнати, фітинги приладів — без змін.",
  technology: "Технологія",
  surfaceMaterials: "Матеріали для поверхонь",
  fixturesTitle: "Прилади, пристрої, двері й вікна",
  houseList: "Список закупів будинку",
  roomList: "Список закупів кімнати",
  inventoryNote:
    "Пораховано з моделі: кожен прилад, пристрій, двері й вікно, а плінтус і шафи — у метрах. Кожна кнопка відкриває пошук самого магазину.",
  pieces: (n) => `${n} шт`,
  metres: (n) => `${n} м`,
  feet: (n) => `${n} фут`,
  itemSize: (dims) => `Розмір у моделі: ${dims} см`,
  beforeBuying: "Перед купівлею",
  storesTitle: "Знайти в магазинах",
  storesNote: "Кожна кнопка відкриває пошук самого магазину; ціну й наявність видно там.",
  nextStep: "Наступним кроком тут з'являться шари та матеріали на 1 м².",
  dataNote: "Дані виробників ще чекають перевірки людиною.",
  areasButton: "Що ремонтуємо?",
  areasIntro:
    "Оберіть частину будинку, щоб побачити, хто може робити роботу, чи потрібен дозвіл у Монреалі і які правила діють.",
  allAreas: "Усі частини будинку",
  areasSearch: "Пошук: душ, тераса, утеплення…",
  areasNoMatch:
    "Нічого не знайдено. Спробуйте інше слово або очистіть пошук, щоб побачити всі частини будинку.",
  builtWhen: "Коли збудовано будинок?",
  houseAges: { unknown: "Не знаю", before1990: "До 1990 року", after1990: "1990 рік або пізніше" },
  owner: {
    yes: "Можна зробити самому",
    partly: "Частину робіт виконує ліцензований підрядник",
    no: "Лише ліцензований підрядник",
  },
  factKinds: {
    who: "Хто виконує роботу",
    permit: "Дозвіл",
    code: "Будівельні норми",
    hazard: "Перед початком",
    grant: "Гранти",
  },
  planIn3D: "Планувати в 3D",
  checksTitle: "Що перевіряє застосунок",
  needTitle: "Що знадобиться",
  buildupsTitle: "З чого складаються поверхні",
  estimateIntro: "Введіть розмір поверхні, щоб побачити, що для неї потрібно.",
  estimateArea: "Площа, м²",
  estimatePerimeter: "Довжина по підлозі, м",
  estimateAreaFt: "Площа, фут²",
  estimatePerimeterFt: "Довжина по підлозі, фут",
  feetShort: "фут",
  unitsLabel: "Одиниці",
  unitsNames: { metric: "Метри", imperial: "Фути" },
  areaTotalTitle: "Усе разом для цієї частини будинку",
  houseListTitle: "Ваш список для всього будинку",
  houseListIntro:
    "Усе, що ви виміряли чи порахували в кожній частині будинку, зібране в одному місці.",
  copyHouseList: "Скопіювати весь список",
  houseTotalTitle: "Усе разом",
  shareHouseList: "Надіслати список",
  printHouseList: "Надрукувати список",
  inYourList: "У вашому списку",
  itemsTitle: "Що купити",
  itemCountIntro: "Вкажіть, скільки потрібно кожного, і список збереться нижче.",
  itemCountLabel: (name) => `Скільки: ${name}`,
  pagesReadOn: (date) => `Офіційні сторінки прочитано ${date}.`,
  itemListTitle: "Ваш список",
  clearArea: "Очистити все введене тут",
  clearHouse: "Очистити весь список",
  clearHouseConfirm: "Так, очистити всі частини будинку",
  keepHouse: "Залишити",
  inDevelopment: "Підбір матеріалів для цієї частини будинку ще в розробці.",
  areasNote:
    "Зібрано з офіційних сторінок за посиланнями й ще не перевірено людиною; перш ніж покладатися, звірте з джерелом.",
};

const ru: Messages = {
  tagline: "Планируйте ремонт комната за комнатой",
  language: "Язык",
  house: "Дом",
  chooseRoom: "Выберите комнату",
  chooseSurface: "Нажмите на пол, стены, душевую или что угодно в комнате",
  back: "К дому",
  close: "Закрыть",
  rooms: {
    living: "Гостиная",
    kitchen: "Кухня",
    bedroom: "Спальня",
    hallway: "Коридор",
    bathroom: "Ванная",
  },
  surfaces: { floor: "Пол", walls: "Стены", shower: "Душевая", ceiling: "Потолок" },
  roles: {
    structure: "Основа",
    substrate: "Базовый слой",
    insulation: "Утепление",
    underlayment: "Подложка",
    membrane: "Мембрана",
    drain: "Трап",
    mortar: "Раствор",
    covering: "Покрытие",
    grout: "Затирка",
    finish: "Отделка",
  },
  buildup: "Предлагаемый пирог",
  buildupNote: "Слои от готовой поверхности вниз до основания.",
  noBuildup: "Для этой поверхности пирог ещё не задан.",
  units: { kg: "кг", m2: "м²", m: "м", L: "л", pcs: "шт." },
  perArea: "на 1 м²",
  perMetre: "на 1 м стыка",
  perEach: "на поверхность",
  forArea: (area) => `на ${area} м²`,
  forLength: (length) => `на ${length} м стыка`,
  packageKind: {
    bag: "мешок",
    roll: "рулон",
    box: "коробка",
    pail: "ведро",
    can: "банка",
    sheet: "лист",
    coil: "бухта",
    length: "хлыст",
  },
  packages: (n, kind, size) => `${n} × ${kind} ${size}`,
  waste: (percent) => `с запасом ${percent}% на подрезку`,
  basis: {
    manufacturer: "данные производителя",
    geometry: "по площади поверхности",
    estimate: "оценка",
  },
  collect: "Собрать закупку",
  purchaseTitle: "Список покупок",
  purchaseNote:
    "Каждая кнопка открывает поиск на сайте магазина; цена и наличие видны там. Количества уже с запасом на подрезку; оценки заменим данными производителя.",
  hidePurchase: "Скрыть список",
  findIn: (name) => `Найти ${name} в магазинах`,
  copyList: "Скопировать список",
  listCopied: "Список скопирован",
  copyEverything: "Скопировать всё для этой части дома",
  page: (n) => `с. ${n}`,
  area: (m2) => `${m2} м²`,
  wallsNote: "Площадь стен от пола до потолка за вычетом дверей, окон и проёмов.",
  categories: {
    cabinetry: "Шкафы и столешницы",
    plumbing: "Сантехника",
    electrical: "Электрика",
    lighting: "Освещение",
    heating: "Отопление",
    ventilation: "Вентиляция",
    door: "Двери",
    window: "Окна",
    hardware: "Фурнитура и аксессуары",
    trim: "Отделочные элементы",
    framing: "Каркас и пиломатериалы",
    insulation: "Утепление",
    membrane: "Мембраны и герметизация",
    roofing: "Кровля",
    cladding: "Облицовка и отливы",
    decking: "Террасы и ограждения",
    concrete: "Бетон",
    drainage: "Водоотвод",
    tile: "Плитка",
  },
  showPipes: "Показать трубы",
  plumbingNote:
    "Диаметры труб, уклоны, сифонные отводы, вентиляция и шаг креплений проверены по документу",
  codeOk: "Сантехника соответствует квебекскому сантехническому кодексу.",
  codeBreaches: (n) => `Сантехника нарушает кодекс в ${n} местах.`,
  ventilationTitle: "Вытяжная вентиляция",
  ventCodeOk: "Вытяжка и её воздуховод соответствуют строительному кодексу Квебека.",
  ventCodeBreaches: (rules) => `Вентилятор нарушает строительный кодекс Квебека: ${rules}.`,
  lightCodeOk:
    "В каждой комнате есть светильник с выключателем, а у входа — наружный свет, как требует строительный кодекс Квебека.",
  lightCodeBreaches: (rules) => `Освещение нарушает строительный кодекс Квебека: ${rules}.`,
  buildingCodeNote: "Проверено по Строительному кодексу Квебека, глава I «Здание»:",
  productsTitle: "Продукты",
  calculator: "Калькулятор комнаты",
  roomType: "Тип комнаты",
  roomTypes: {
    dry: "Сухая комната",
    kitchen: "Кухня",
    bathroom: "Ванная комната",
    basement: "Подвал",
  },
  lengthM: "Длина, м",
  widthM: "Ширина, м",
  heightM: "Высота, м",
  doorsN: "Дверей",
  windowsN: "Окон",
  calcAreas: (floor, walls, ceiling) =>
    `Пол ${floor} м² · стены ${walls} м² · потолок ${ceiling} м²`,
  openingsNote: "Двери считаются размером 0,76 × 2,03 м, окна — 1,2 × 1,2 м.",
  trimTitle: "Отделка",
  electricalTitle: "Электропроводка",
  electricalNote:
    "Оценка: розетка на каждые 3,6 м стены, выключатель на каждую дверь, потолочный светильник на 15 м², коробка на каждое устройство; кабель — кольцо вокруг комнаты, спуск к каждому устройству и 5 м до щитка. Проверьте с электриком по электрическому кодексу Квебека.",
  plumbingCalcTitle: "Сантехническая разводка",
  plumbingCalcNote:
    "Оценка, масштабированная с примера ванной, которая соответствует квебекскому сантехническому кодексу: трубы и крепления — по периметру комнаты, фитинги приборов — без изменений.",
  technology: "Технология",
  surfaceMaterials: "Материалы для поверхностей",
  fixturesTitle: "Приборы, устройства, двери и окна",
  houseList: "Список покупок для дома",
  roomList: "Список покупок для комнаты",
  inventoryNote:
    "Посчитано по модели: каждый прибор, устройство, дверь и окно, а плинтус и шкафы — в метрах. Каждая кнопка открывает поиск самого магазина.",
  pieces: (n) => `${n} шт`,
  metres: (n) => `${n} м`,
  feet: (n) => `${n} фут`,
  itemSize: (dims) => `Размер в модели: ${dims} см`,
  beforeBuying: "Перед покупкой",
  storesTitle: "Найти в магазинах",
  storesNote: "Каждая кнопка открывает поиск самого магазина; цену и наличие видно там.",
  nextStep: "Следующим шагом здесь появятся слои и материалы на 1 м².",
  dataNote: "Данные производителей ещё ждут проверки человеком.",
  areasButton: "Что ремонтируем?",
  areasIntro:
    "Выберите часть дома, чтобы увидеть, кто может делать работу, нужно ли разрешение в Монреале и какие правила действуют.",
  allAreas: "Все части дома",
  areasSearch: "Поиск: душ, терраса, утепление…",
  areasNoMatch:
    "Ничего не найдено. Попробуйте другое слово или очистите поиск, чтобы увидеть все части дома.",
  builtWhen: "Когда построен дом?",
  houseAges: { unknown: "Не знаю", before1990: "До 1990 года", after1990: "1990 год или позже" },
  owner: {
    yes: "Можно сделать самому",
    partly: "Часть работ выполняет лицензированный подрядчик",
    no: "Только лицензированный подрядчик",
  },
  factKinds: {
    who: "Кто выполняет работу",
    permit: "Разрешение",
    code: "Строительные нормы",
    hazard: "Перед началом",
    grant: "Гранты",
  },
  planIn3D: "Планировать в 3D",
  checksTitle: "Что проверяет приложение",
  needTitle: "Что понадобится",
  buildupsTitle: "Из чего состоят поверхности",
  estimateIntro: "Введите размер поверхности, чтобы увидеть, что для неё нужно.",
  estimateArea: "Площадь, м²",
  estimatePerimeter: "Длина по полу, м",
  estimateAreaFt: "Площадь, фут²",
  estimatePerimeterFt: "Длина по полу, фут",
  feetShort: "фут",
  unitsLabel: "Единицы",
  unitsNames: { metric: "Метры", imperial: "Футы" },
  areaTotalTitle: "Всё вместе для этой части дома",
  houseListTitle: "Ваш список для всего дома",
  houseListIntro: "Всё, что вы измерили или посчитали в каждой части дома, собрано в одном месте.",
  copyHouseList: "Скопировать весь список",
  houseTotalTitle: "Всё вместе",
  shareHouseList: "Отправить список",
  printHouseList: "Распечатать список",
  inYourList: "В вашем списке",
  itemsTitle: "Что купить",
  itemCountIntro: "Укажите, сколько нужно каждого, и список соберётся ниже.",
  itemCountLabel: (name) => `Сколько: ${name}`,
  pagesReadOn: (date) => `Официальные страницы прочитаны ${date}.`,
  itemListTitle: "Ваш список",
  clearArea: "Очистить всё введённое здесь",
  clearHouse: "Очистить весь список",
  clearHouseConfirm: "Да, очистить все части дома",
  keepHouse: "Оставить",
  inDevelopment: "Подбор материалов для этой части дома ещё в разработке.",
  areasNote:
    "Собрано с официальных страниц по ссылкам и ещё не проверено человеком; прежде чем полагаться, сверьте с источником.",
};

const fr: Messages = {
  tagline: "Planifiez vos rénovations pièce par pièce",
  language: "Langue",
  house: "Maison",
  chooseRoom: "Choisissez une pièce",
  chooseSurface: "Cliquez sur le plancher, les murs, la douche ou tout objet de la pièce",
  back: "Retour à la maison",
  close: "Fermer",
  rooms: {
    living: "Salon",
    kitchen: "Cuisine",
    bedroom: "Chambre",
    hallway: "Couloir",
    bathroom: "Salle de bain",
  },
  surfaces: { floor: "Plancher", walls: "Murs", shower: "Douche", ceiling: "Plafond" },
  roles: {
    structure: "Structure",
    substrate: "Couche de base",
    insulation: "Isolation",
    underlayment: "Sous-couche",
    membrane: "Membrane",
    drain: "Drain",
    mortar: "Mortier",
    covering: "Revêtement",
    grout: "Coulis",
    finish: "Finition",
  },
  buildup: "Assemblage proposé",
  buildupNote: "Les couches, de la surface finie jusqu'à la structure.",
  noBuildup: "Aucun assemblage n'est encore défini pour cette surface.",
  units: { kg: "kg", m2: "m²", m: "m", L: "L", pcs: "pc" },
  perArea: "par m²",
  perMetre: "par m de joint",
  perEach: "par surface",
  forArea: (area) => `pour ${area} m²`,
  forLength: (length) => `pour ${length} m de joint`,
  packageKind: {
    bag: "sac",
    roll: "rouleau",
    box: "boîte",
    pail: "seau",
    can: "gallon",
    sheet: "feuille",
    coil: "rouleau",
    length: "longueur",
  },
  packages: (n, kind, size) => `${n} × ${kind} de ${size}`,
  waste: (percent) => `inclut ${percent} % pour les coupes`,
  basis: {
    manufacturer: "données du fabricant",
    geometry: "selon la surface",
    estimate: "estimation",
  },
  collect: "Préparer les achats",
  purchaseTitle: "Liste d'achats",
  purchaseNote:
    "Chaque bouton ouvre la recherche du magasin; le prix et le stock y sont affichés. Les quantités incluent la marge de coupe; les estimations seront remplacées par les données du fabricant.",
  hidePurchase: "Masquer la liste",
  findIn: (name) => `Trouver ${name} en magasin`,
  copyList: "Copier la liste",
  listCopied: "Liste copiée",
  copyEverything: "Copier tout pour cette partie de la maison",
  page: (n) => `p. ${n}`,
  area: (m2) => `${m2} m²`,
  wallsNote: "Surface des murs du plancher au plafond, moins les portes, fenêtres et passages.",
  categories: {
    cabinetry: "Armoires et comptoirs",
    plumbing: "Plomberie",
    electrical: "Électricité",
    lighting: "Éclairage",
    heating: "Chauffage",
    ventilation: "Ventilation",
    door: "Portes",
    window: "Fenêtres",
    hardware: "Quincaillerie et accessoires",
    trim: "Moulures",
    framing: "Charpente et bois",
    insulation: "Isolation",
    membrane: "Membranes et étanchéité",
    roofing: "Toiture",
    cladding: "Revêtement et solins",
    decking: "Terrasses et garde-corps",
    concrete: "Béton",
    drainage: "Drainage",
    tile: "Carrelage",
  },
  showPipes: "Afficher la tuyauterie",
  plumbingNote:
    "Diamètres, pentes, bras de siphon, ventilation et espacement des supports vérifiés selon le",
  codeOk: "La plomberie est conforme au code de plomberie du Québec.",
  codeBreaches: (n) => `La plomberie enfreint le code à ${n} endroit(s).`,
  ventilationTitle: "Ventilation d’extraction",
  ventCodeOk:
    "Le ventilateur d’extraction et son conduit respectent le Code de construction du Québec.",
  ventCodeBreaches: (rules) =>
    `Le ventilateur ne respecte pas le Code de construction du Québec : ${rules}.`,
  lightCodeOk:
    "Chaque pièce a un luminaire commandé par interrupteur et l’entrée un éclairage extérieur, comme l’exige le Code de construction du Québec.",
  lightCodeBreaches: (rules) =>
    `L’éclairage ne respecte pas le Code de construction du Québec : ${rules}.`,
  buildingCodeNote: "Vérifié selon le Code de construction du Québec, chapitre I, Bâtiment :",
  productsTitle: "Produits",
  calculator: "Calculateur de pièce",
  roomType: "Type de pièce",
  roomTypes: {
    dry: "Pièce sèche",
    kitchen: "Cuisine",
    bathroom: "Salle de bain",
    basement: "Sous-sol",
  },
  lengthM: "Longueur, m",
  widthM: "Largeur, m",
  heightM: "Hauteur, m",
  doorsN: "Portes",
  windowsN: "Fenêtres",
  calcAreas: (floor, walls, ceiling) =>
    `Plancher ${floor} m² · murs ${walls} m² · plafond ${ceiling} m²`,
  openingsNote: "Portes comptées à 0,76 × 2,03 m et fenêtres à 1,2 × 1,2 m.",
  trimTitle: "Moulures",
  electricalTitle: "Électricité brute",
  electricalNote:
    "Estimation : une prise par 3,6 m de mur, un interrupteur par porte, un plafonnier par 15 m², une boîte par dispositif; câble pour une boucle autour de la pièce, une descente à chaque dispositif et 5 m jusqu'au panneau. Faites-la vérifier selon le code de l'électricité du Québec par votre électricien.",
  plumbingCalcTitle: "Plomberie brute",
  plumbingCalcNote:
    "Estimation tirée de la salle de bain exemple, conforme au code de plomberie du Québec : tuyaux et supports selon le périmètre de la pièce, raccords des appareils tels quels.",
  technology: "Technique",
  surfaceMaterials: "Matériaux des surfaces",
  fixturesTitle: "Appareils, dispositifs, portes et fenêtres",
  houseList: "Liste d'achats de la maison",
  roomList: "Liste d'achats de la pièce",
  inventoryNote:
    "Compté à partir du modèle : chaque appareil, dispositif, porte et fenêtre, et les plinthes et armoires au mètre. Chaque bouton ouvre la recherche du magasin.",
  pieces: (n) => `${n} pcs`,
  metres: (n) => `${n} m`,
  feet: (n) => `${n} pi`,
  itemSize: (dims) => `Taille dans le modèle : ${dims} cm`,
  beforeBuying: "Avant d'acheter",
  storesTitle: "Trouver en magasin",
  storesNote:
    "Chaque bouton ouvre la recherche du magasin; le prix et la disponibilité y sont affichés.",
  nextStep: "Les couches et les matériaux au mètre carré s'afficheront ici à la prochaine étape.",
  dataNote: "Les données des fabricants attendent encore une vérification humaine.",
  areasButton: "Qu'est-ce qu'on rénove?",
  areasIntro:
    "Choisissez une partie de la maison pour voir qui peut faire les travaux, la question du permis à Montréal et les règles qui s'appliquent.",
  allAreas: "Toutes les parties de la maison",
  areasSearch: "Chercher : douche, terrasse, isolation…",
  areasNoMatch:
    "Aucun résultat. Essayez un autre mot, ou effacez la recherche pour voir toutes les parties de la maison.",
  builtWhen: "Quand la maison a-t-elle été construite?",
  houseAges: { unknown: "Je ne sais pas", before1990: "Avant 1990", after1990: "En 1990 ou après" },
  owner: {
    yes: "Vous pouvez le faire vous-même",
    partly: "Une partie exige un entrepreneur titulaire de licence",
    no: "Entrepreneur titulaire de licence seulement",
  },
  factKinds: {
    who: "Qui fait les travaux",
    permit: "Permis",
    code: "Code de construction",
    hazard: "Avant de commencer",
    grant: "Subventions",
  },
  planIn3D: "Planifier en 3D",
  checksTitle: "Ce que l'application vérifie",
  needTitle: "Ce qu'il vous faut",
  buildupsTitle: "Comment les surfaces sont construites",
  estimateIntro: "Entrez la taille de la surface pour voir ce qu'il lui faut.",
  estimateArea: "Surface, m²",
  estimatePerimeter: "Longueur au sol, m",
  estimateAreaFt: "Surface, pi²",
  estimatePerimeterFt: "Longueur au sol, pi",
  feetShort: "pi",
  unitsLabel: "Unités",
  unitsNames: { metric: "Mètres", imperial: "Pieds" },
  areaTotalTitle: "Tout pour cette partie de la maison",
  houseListTitle: "Votre liste pour toute la maison",
  houseListIntro:
    "Ce que vous avez mesuré ou compté dans chaque partie de la maison, réuni au même endroit.",
  copyHouseList: "Copier toute la liste",
  houseTotalTitle: "Tout ensemble",
  shareHouseList: "Envoyer la liste",
  printHouseList: "Imprimer la liste",
  inYourList: "Dans votre liste",
  itemsTitle: "À acheter",
  itemCountIntro: "Indiquez combien il vous en faut, et la liste se forme plus bas.",
  itemCountLabel: (name) => `Combien : ${name}`,
  pagesReadOn: (date) => `Pages officielles lues le ${date}.`,
  itemListTitle: "Votre liste",
  clearArea: "Effacer ce que j’ai saisi ici",
  clearHouse: "Effacer toute la liste",
  clearHouseConfirm: "Oui, effacer toutes les parties de la maison",
  keepHouse: "Garder",
  inDevelopment: "Le choix des matériaux pour cette partie de la maison est en développement.",
  areasNote:
    "Tiré des pages officielles en lien et pas encore vérifié par une personne; vérifiez la source avant de vous y fier.",
};

export const MESSAGES: Record<Language, Messages> = { en, uk, ru, fr };

const STORAGE_KEY = "buildwise.language";

const isLanguage = (value: string | null | undefined): value is Language =>
  LANGUAGES.some((l) => l.code === value);

/** The saved choice, else the browser's preferred supported language, else English. */
export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be unavailable (private mode); fall back to the browser.
  }
  const preferred = typeof navigator === "undefined" ? [] : navigator.languages;
  for (const tag of preferred) {
    const code = tag.slice(0, 2).toLowerCase();
    if (isLanguage(code)) return code;
  }
  return "en";
}

/** Translate a text from the knowledge base; English is the source and fallback. */
export function translateData(
  text: string,
  language: Language,
  knowledge: Knowledge = KNOWLEDGE,
): string {
  if (language === "en") return text;
  return knowledge.translations[language]?.[text] ?? text;
}

interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Messages;
  d: (text: string) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({
  children,
  language: fixed,
}: {
  children: ReactNode;
  language?: Language;
}) {
  const [language, setLanguageState] = useState<Language>(() => fixed ?? initialLanguage());

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<I18n>(
    () => ({
      language,
      setLanguage: (next) => {
        setLanguageState(next);
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // Not saving the choice is fine.
        }
      },
      t: MESSAGES[language],
      d: (text) => translateData(text, language),
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}
