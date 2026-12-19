import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { areas } from "./calculator";
import type { HouseSceneProps } from "./house/HouseScene";
import { I18nProvider, type Language, MESSAGES } from "./i18n";

// WebGL is not available in jsdom; the scene is replaced by plain buttons.
vi.mock("./house/HouseScene", () => ({
  default: ({ onRoom, onItem }: HouseSceneProps) => (
    <>
      <button type="button" onClick={() => onRoom("bathroom")}>
        3D bathroom
      </button>
      <button
        type="button"
        onClick={() =>
          onItem({ item: "toilet", object: "toilet_0", room: "bathroom", size: [70, 42, 82] })
        }
      >
        3D toilet
      </button>
    </>
  ),
}));

vi.mock("./house/webgl", () => ({ supportsWebGL: () => true }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** Renders the app for someone who has already chosen the beginner mode, the
 * mode that keeps every hint and step on screen. */
const renderApp = (language: Language = "en") => {
  localStorage.setItem("buildwise:mode", JSON.stringify("beginner"));
  // the start menu has already asked the year, unless a test chose one
  if (localStorage.getItem("buildwise:house-age") === null) {
    localStorage.setItem("buildwise:house-age", JSON.stringify("unknown"));
  }
  return render(
    <I18nProvider language={language}>
      <App />
    </I18nProvider>,
  );
};

/** Taps a room on the plan the house opens on, which opens the room in 3D. */
const tapRoom = (name: string) =>
  fireEvent.click(screen.getByText(name, { selector: "title" }).parentElement as Element);

const openBathroom = async (language: Language = "en") => {
  tapRoom(MESSAGES[language].rooms.bathroom);
  await screen.findByRole("button", { name: "3D bathroom" });
};

test("starts at the house and asks for a room", async () => {
  renderApp();
  expect(screen.getByRole("status").textContent).toBe("Tap a room to open it in 3D");
  expect(screen.getByText("Bathroom", { selector: "title" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "3D bathroom" })).toBeNull();
});

test("choosing the bathroom offers its floor, shower and walls", async () => {
  renderApp();
  await openBathroom();
  const picker = screen.getByRole("group", {
    name: "Click the floor, the walls, the shower or anything in the room",
  });
  const names = within(picker)
    .getAllByRole("button")
    .map((b) => b.textContent);
  expect(names).toEqual([
    "Floor",
    "Shower",
    "Walls",
    "Ceiling",
    "Show pipes and wiring",
    "Show framing",
    "Room shopping list",
  ]);
});

test("the bathroom floor shows its area without the shower", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  const sheet = screen.getByRole("complementary");
  expect(within(sheet).getByRole("heading", { name: "Floor" })).toBeDefined();
  expect(within(sheet).getByText("6.42 m²")).toBeDefined();
});

test("the breadcrumb leads back to the house", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "House" }));
  expect(screen.getByRole("status").textContent).toBe("Tap a room to open it in 3D");
});

test.each([
  ["uk", "Торкніться кімнати, щоб відкрити її в 3D", "Ванна кімната"],
  ["ru", "Нажмите на комнату, чтобы открыть её в 3D", "Ванная"],
  ["fr", "Touchez une pièce pour l'ouvrir en 3D", "Salle de bain"],
] as const)("speaks %s", async (language, prompt, bathroom) => {
  renderApp(language);
  expect(screen.getByRole("status").textContent).toBe(prompt);
  await openBathroom(language);
  expect(screen.getByRole("button", { name: bathroom })).toBeDefined();
});

test("the bathroom floor proposes a waterproof build-up with Schluter DITRA", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  const buildup = screen.getByRole("region", { name: "Proposed build-up" });
  expect(within(buildup).getByText("Schluter DITRA")).toBeDefined();
  // layers run from the covering down to the structure
  const roles = within(buildup)
    .getAllByText(/Covering|Grout|Mortar|Membrane|Base layer|Structure/)
    .map((e) => e.textContent);
  expect(roles[0]).toBe("Grout");
  expect(roles[roles.length - 1]).toBe("Structure");
});

test("the bathroom wall build-up names Schluter KERDI-BOARD", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Walls" }));
  const buildup = screen.getByRole("region", { name: "Proposed build-up" });
  expect(within(buildup).getByText("Schluter KERDI-BOARD")).toBeDefined();
});

test("the build-up is translated", async () => {
  renderApp("uk");
  await openBathroom("uk");
  fireEvent.click(screen.getByRole("button", { name: "Підлога" }));
  const buildup = screen.getByRole("region", { name: "Пропонований пиріг" });
  expect(within(buildup).getByText("Лаги перекриття")).toBeDefined();
});

test("collecting the purchase lists each material with store search links", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  fireEvent.click(screen.getByRole("button", { name: "Collect purchase" }));
  const list = screen.getByRole("region", { name: "Shopping list", hidden: true });
  expect(within(list).getByText("39.4 kg · 2 × bag of 22.68 kg")).toBeDefined();
  const ditra = within(list).getByRole("list", { name: "Find Schluter DITRA in stores" });
  const rona = within(ditra).getByRole("link", { name: "RONA" });
  expect(rona.getAttribute("href")).toBe("https://www.rona.ca/en/search?q=Schluter%20DITRA");
  expect(rona.getAttribute("target")).toBe("_blank");
});

test("each layer shows its rate per square metre", async () => {
  renderApp("uk");
  await openBathroom("uk");
  fireEvent.click(screen.getByRole("button", { name: "Підлога" }));
  const buildup = screen.getByRole("region", { name: "Пропонований пиріг" });
  expect(within(buildup).getByText("2,12 кг на 1 м²")).toBeDefined();
  expect(
    within(buildup).getAllByRole("link", { name: "Schluter-DITRA Installation Handbook, с. 19" })
      .length,
  ).toBe(2);
});

test("clicking a fixture shows what to check and opens the stores' search", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "3D toilet" }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Toilet");
  expect(screen.getByText("Size in the model: 70 × 42 × 82 cm")).toBeDefined();
  expect(screen.getByText(/measure the rough-in/)).toBeDefined();
  const stores = screen.getByRole("list", { name: "Find Toilet in stores" });
  expect(within(stores).getByRole("link", { name: "RONA" }).getAttribute("href")).toBe(
    "https://www.rona.ca/en/search?q=toilet",
  );
  expect(screen.getByRole("navigation").textContent).toContain("Toilet");
});

test("a fixture's card counts what it takes to install it", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "3D toilet" }));
  const kit = screen.getByRole("region", { name: "What it takes to install or replace it" });
  expect(within(kit).getByText("Toilet seal with closet bolts")).toBeDefined();
  expect(within(kit).getByText(/new wax ring/)).toBeDefined();
});

test("the item card speaks the person's language", async () => {
  renderApp("uk");
  await openBathroom("uk");
  fireEvent.click(screen.getByRole("button", { name: "3D toilet" }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Унітаз");
  expect(screen.getByText("Ванна кімната · Сантехніка")).toBeDefined();
  expect(screen.getByText(/виміряйте відстань від готової стіни/)).toBeDefined();
});

test("the room shopping list counts what the bathroom needs, with store links", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Room shopping list" }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Room shopping list");
  expect(screen.getByText("7.78 m")).toBeDefined();
  const fan = screen.getByRole("list", { name: "Find Bathroom exhaust fan in stores" });
  expect(within(fan).getByRole("link", { name: "RONA" }).getAttribute("href")).toBe(
    "https://www.rona.ca/en/search?q=Panasonic%20FV-0511VQ1",
  );
});

test("a line goes to the cart, and a typed price adds Quebec's taxes", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Room shopping list" }));
  const [add] = screen.getAllByRole("button", { name: "Add Bathroom exhaust fan to the cart" });
  if (!add) throw new Error("no + button for the fan");
  fireEvent.click(add);
  fireEvent.click(screen.getByRole("button", { name: "Cart (1)" }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Cart");
  fireEvent.change(screen.getByRole("spinbutton", { name: /^Price of / }), {
    target: { value: "100" },
  });
  expect(screen.getByText(/114\.98/)).toBeDefined();
  expect(JSON.parse(localStorage.getItem("buildwise:cart") ?? "{}")).not.toEqual({});
});

test("the house shopping list is offered before a room is chosen, in Ukrainian", async () => {
  renderApp("uk");
  fireEvent.click(screen.getByRole("button", { name: "Список закупів будинку" }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Список закупів будинку");
  expect(screen.getByText("Датчик диму та CO")).toBeDefined();
});

test("a surface offers technologies, and the room list follows the choice", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Walls" }));
  const technology = screen.getByRole("group", { name: "Technology" });
  expect(within(technology).getAllByRole("radio")).toHaveLength(4);
  fireEvent.click(
    within(technology).getByRole("radio", { name: "Moisture-resistant painted wall" }),
  );
  expect(screen.getAllByText("Benjamin Moore Aura Bath & Spa Matte").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: "Bathroom" }));
  fireEvent.click(screen.getByRole("button", { name: "Room shopping list" }));
  const materials = screen.getByRole("list", {
    name: "Find Benjamin Moore Aura Bath & Spa Matte in stores",
  });
  expect(materials).toBeDefined();
  // walls 26.58 m² and ceiling 7.5 m² of paint at 0.23 L/m²: 3 cans of 3.79 L
  expect(screen.getByText(/7.9 L · 3 × can of 3.79 L/)).toBeDefined();
});

test("the technology and product picked in the planner are there on the next visit", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Walls" }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Technology" })).getByRole("radio", {
      name: "Moisture-resistant painted wall",
    }),
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Bathroom paint" }), {
    target: { value: "sico-evolution-867" },
  });
  cleanup();

  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Walls" }));
  expect(
    within(screen.getByRole("group", { name: "Technology" })).getByRole("radio", {
      name: "Moisture-resistant painted wall",
    }),
  ).toHaveProperty("checked", true);
  expect(screen.getByRole("combobox", { name: "Bathroom paint" })).toHaveProperty(
    "value",
    "sico-evolution-867",
  );
});

test("the calculator offers products for each slot and follows the pick", async () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "Room calculator" }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Walls · Technology" })).getByRole("radio", {
      name: "Moisture-resistant painted wall",
    }),
  );
  const paint = screen.getByRole("combobox", { name: "Bathroom paint" });
  fireEvent.change(paint, { target: { value: "sico-evolution-867" } });
  expect(screen.getAllByText("Sico Evolution Semi-Gloss (867)").length).toBeGreaterThan(0);
  expect(
    within(screen.getByRole("list", { name: "Find Sico Evolution Semi-Gloss (867) in stores" }))
      .getByRole("link", { name: "RONA" })
      .getAttribute("href"),
  ).toBe("https://www.rona.ca/en/search?q=Sico%20Evolution%20semi%20gloss");
});

test("my bathroom takes an L-shaped size, keeps the project and prints it", () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Project name" }), {
    target: { value: "Upstairs bath" },
  });
  fireEvent.click(screen.getByRole("radio", { name: "L-shaped" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Length, m" }), {
    target: { value: "3" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Width, m" }), {
    target: { value: "2.5" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Cut-out length, m" }), {
    target: { value: "1" },
  });
  // 3 x 2.5 m less the 1 x 0.8 m corner: 6.7 m² of floor and ceiling
  const fmt = (n: number) => n.toLocaleString("en", { maximumFractionDigits: 2 });
  const box = areas({ length: 3, width: 2.5, height: 2.4, doors: 1, windows: 0 });
  expect(screen.getByText(MESSAGES.en.calcAreas("6.7", fmt(box.walls), "6.7"))).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Save as PDF or print" }));
  expect(print).toHaveBeenCalledTimes(1);
  print.mockRestore();

  // closing and opening again, as on the next visit, finds the same project
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  expect(screen.getByRole("heading", { name: "Upstairs bath" })).toBeTruthy();
  expect(
    (screen.getByRole("spinbutton", { name: "Cut-out length, m" }) as HTMLInputElement).value,
  ).toBe("1");
  expect(localStorage.getItem("buildwise:projects")).toContain("Upstairs bath");
});

test("my bathroom adds up a budget from typed prices and the labour quoted", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  const section = screen.getByRole("region", { name: "Budget" });
  const prices = within(section).getAllByRole("spinbutton", { name: /^Price of / });
  expect(prices.length).toBeGreaterThan(5);
  const total = () => within(section).getByRole("region", { name: "Preliminary cost" });
  expect(within(total()).getByText(MESSAGES.en.budgetEmpty)).toBeTruthy();

  const money = (n: number) =>
    n.toLocaleString("en", { style: "currency", currency: "CAD", currencyDisplay: "symbol" });
  fireEvent.change(
    within(section).getByRole("spinbutton", {
      name: "Labour quoted by the contractor, before tax, $",
    }),
    { target: { value: "1000" } },
  );
  // labour alone: 1000 $ plus GST 50 $ and QST 99.75 $
  expect(within(total()).getByText(money(1149.75))).toBeTruthy();
  expect(within(total()).getByText(MESSAGES.en.budgetUnpriced(prices.length))).toBeTruthy();

  const [first] = prices;
  if (!first) throw new Error("no price field");
  fireEvent.change(first, { target: { value: "10" } });
  expect(within(total()).getByText(MESSAGES.en.budgetUnpriced(prices.length - 1))).toBeTruthy();
  expect(within(section).getByText(/^price of /)).toBeTruthy();
  expect(localStorage.getItem("buildwise:cart-price-dates")).toContain("rona|");

  // the labour stays with the project
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  fireEvent.click(screen.getByRole("button", { name: "My bathroom" }));
  expect(
    (
      screen.getByRole("spinbutton", {
        name: "Labour quoted by the contractor, before tax, $",
      }) as HTMLInputElement
    ).value,
  ).toBe("1000");
});

test("the renovation panel lists every part of the house", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const sheet = screen.getByRole("complementary");
  const names = within(sheet)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("strong")?.textContent);
  expect(names).toHaveLength(12);
  expect(names[0]).toBe("Bathroom");
  expect(names).toContain("Electrical");
});

test("electrical work is marked for a licensed contractor", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Electrical/ }));
  const sheet = screen.getByRole("complementary");
  expect(within(sheet).getByRole("heading", { level: 1 }).textContent).toBe("Electrical");
  expect(within(sheet).getAllByText("Licensed contractor only").length).toBeGreaterThan(0);
  expect(within(sheet).getByText(/in development/)).toBeDefined();
});

test("the asbestos warning goes away for a house built in 1990 or later", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Floors/ }));
  expect(screen.queryByRole("heading", { name: "Before you start" })).not.toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "When was the house built?" }), {
    target: { value: "after1990" },
  });
  expect(screen.queryByRole("heading", { name: "Before you start" })).toBeNull();
});

test("the bathroom opens its 3D planner", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Bathroom/ }));
  fireEvent.click(screen.getByRole("button", { name: "Plan it in 3D" }));
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe(
    "Click the floor, the walls, the shower or anything in the room",
  );
});

test("the renovation panel finds a part of the house by what the work takes", () => {
  renderApp("uk");
  fireEvent.click(screen.getByRole("button", { name: "Що ремонтуємо?" }));
  const search = screen.getByRole("searchbox", { name: "Пошук: душ, тераса, утеплення…" });
  fireEvent.change(search, { target: { value: "тераса" } });
  expect(screen.queryByRole("button", { name: /^Ванна/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Ґанок, сходи і двір/ }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ґанок, сходи і двір");
});

test("counting items of a part of the house makes a list", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  expect(screen.queryByRole("heading", { name: "Your list" })).toBeNull();
  fireEvent.change(screen.getByRole("spinbutton", { name: "How many: Shut-off valve" }), {
    target: { value: "2" },
  });
  const list = screen.getByRole("heading", { name: "Your list" }).closest("section");
  if (!list) throw new Error("no list");
  expect(within(list).getByText("2 pcs")).toBeDefined();
});

test("what was typed for a part of the house is there on the next visit, until cleared", () => {
  const openPlumbing = () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
    // the first is the list of parts; the whole house's list names Plumbing too
    const [plumbing] = screen.getAllByRole("button", { name: /^Plumbing/ });
    if (!plumbing) throw new Error("no plumbing");
    fireEvent.click(plumbing);
    return screen.getByRole("spinbutton", { name: "How many: Shut-off valve" });
  };
  fireEvent.change(openPlumbing(), { target: { value: "3" } });
  cleanup();
  expect(openPlumbing()).toHaveProperty("value", "3");
  fireEvent.click(screen.getByRole("button", { name: "Clear what I entered here" }));
  expect(screen.getByRole("spinbutton", { name: "How many: Shut-off valve" })).toHaveProperty(
    "value",
    "",
  );
  expect(screen.queryByRole("heading", { name: "Your list" })).toBeNull();
});

test("the layers and the counted items of a part of the house copy together", async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  try {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
    fireEvent.click(screen.getByRole("button", { name: /^Porches, steps and yard/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "How many: Deck screws" }), {
      target: { value: "2" },
    });
    const everything = { name: "Copy everything for this part of the house" };
    expect(screen.queryByRole("button", everything)).toBeNull();
    const deck = screen.getByText("Wood deck on concrete piers").closest("details");
    if (!deck) throw new Error("no deck build-up");
    const area = within(deck).getByRole("spinbutton", { name: "Area, m²", hidden: true });
    fireEvent.change(area, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", everything));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Deck boards"));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("- Deck screws: 2 pcs"));
  } finally {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

test("the plumbing question keeps only the pipes being worked on", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  const valve = { name: "How many: Shut-off valve" };
  expect(screen.getByRole("spinbutton", valve)).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "Drains and vents" }));
  expect(screen.queryByRole("spinbutton", valve)).toBeNull();
  expect(screen.getByRole("spinbutton", { name: "How many: P-trap, 1-1/4 in" })).toBeDefined();
});

test("a part of the house groups its materials by system, with a note on where each goes", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Porches, steps and yard/ }));
  const outdoor = screen.getByRole("region", { name: "Yard and deck" });
  expect(
    within(outdoor).getByRole("spinbutton", { name: "How many: Deck joist tape" }),
  ).toBeDefined();
  expect(within(outdoor).getByText(/keeps water out of the screw holes/)).toBeDefined();
  const tools = screen.getByRole("region", { name: "Hardware and safety" });
  expect(within(tools).getByRole("spinbutton", { name: "How many: Carriage bolt" })).toBeDefined();
});

test("what was counted in a part of the house shows in the whole house's list", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  expect(screen.queryByRole("heading", { name: "Your list for the whole house" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "How many: Shut-off valve" }), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByRole("button", { name: /All parts of the house/ }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).getByRole("heading", { name: "Plumbing" })).toBeDefined();
  expect(within(list).getByText("2 pcs")).toBeDefined();
  expect(screen.getByRole("button", { name: /^Plumbing.*In your list/ })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Bathroom.*In your list/ })).toBeNull();
});

test("the whole house's list adds up what two parts of the house share", () => {
  localStorage.setItem("buildwise:area:basement:counts", JSON.stringify({ smoke_co_alarm: 2 }));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  expect(screen.queryByRole("heading", { name: "All together" })).toBeNull();
  cleanup();

  localStorage.setItem(
    "buildwise:area:living-bedroom:counts",
    JSON.stringify({ smoke_co_alarm: 1 }),
  );
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).getByRole("heading", { name: "All together" })).toBeDefined();
  expect(within(list).getByText("3 pcs")).toBeDefined();
});

test("a long list of facts of one kind starts folded, and hazards never do", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Heating, ventilation/ }));
  const grants = screen.getByRole("heading", { name: "Grants" }).closest("details");
  expect(grants?.open).toBe(false);
  const hazard = document.querySelector("details.facts-hazard");
  expect(hazard instanceof HTMLDetailsElement && hazard.open).toBe(true);
});

test("folded facts open while the page prints and fold back after", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Heating, ventilation/ }));
  const grants = screen.getByRole("heading", { name: "Grants" }).closest("details");
  expect(grants?.open).toBe(false);
  fireEvent(window, new Event("beforeprint"));
  expect(grants?.open).toBe(true);
  fireEvent(window, new Event("afterprint"));
  expect(grants?.open).toBe(false);
});

test("searching for a grant's name finds the parts of the house it pays for", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "LogisVert" } });
  expect(screen.getByRole("button", { name: /^Kitchen.*Grants/ })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Bathroom/ })).toBeNull();
});

test("the whole house's list gathers the permits and grants of its parts", () => {
  localStorage.setItem("buildwise:area:basement:counts", JSON.stringify({ smoke_co_alarm: 2 }));
  localStorage.setItem("buildwise:area:attic-roof:counts", JSON.stringify({ rafter_vent: 4 }));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(
    within(list).getByRole("heading", { name: "Permits, hazards and grants for your list" }),
  ).toBeDefined();
  expect(within(list).getByRole("heading", { name: "Grants" })).toBeDefined();
  expect(within(list).getAllByText(/^Basement, Attic and roof:/).length).toBeGreaterThan(0);
});

test("the whole house's list says how many packages and where to find each material", () => {
  localStorage.setItem(
    "buildwise:area:porches-yard:measures",
    JSON.stringify({ "wood-deck": { area: 20, perimeter: 0 } }),
  );
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).getByRole("list", { name: /^Find Pressure-treated joists/ })).toBeDefined();
  expect(within(list).getAllByText(/estimate/i).length).toBeGreaterThan(0);
});

test("a line of the whole house's list can be ticked as bought, and stays ticked", () => {
  localStorage.setItem("buildwise:area:plumbing:counts", JSON.stringify({ shutoff_valve: 2 }));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).queryByText("1 of 1 bought")).toBeNull();
  fireEvent.click(within(list).getByRole("checkbox", { name: "Bought: Shut-off valve" }));
  expect(within(list).getByText("1 of 1 bought")).toBeDefined();
  cleanup();

  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  expect(screen.getByRole("checkbox", { name: "Bought: Shut-off valve" })).toHaveProperty(
    "checked",
    true,
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear the whole list" }));
  fireEvent.click(screen.getByRole("button", { name: /^Yes/ }));
  expect(localStorage.getItem("buildwise:bought")).toBeNull();
});

test("a part of the house in the whole house's list opens with what was counted", () => {
  localStorage.setItem("buildwise:area:plumbing:counts", JSON.stringify({ shutoff_valve: 2 }));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  fireEvent.click(within(list).getByRole("button", { name: "Plumbing" }));
  expect(screen.getByRole("spinbutton", { name: "How many: Shut-off valve" })).toHaveProperty(
    "value",
    "2",
  );
});

test("the whole house's list can be sent where the phone can share", () => {
  localStorage.setItem("buildwise:area:plumbing:counts", JSON.stringify({ shutoff_valve: 2 }));
  const send = { name: "Send the list" };
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  expect(screen.queryByRole("button", send)).toBeNull();
  cleanup();

  const share = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "share", { value: share, configurable: true });
  try {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
    fireEvent.click(screen.getByRole("button", send));
    expect(share).toHaveBeenCalledWith({
      title: "Your list for the whole house",
      text: expect.stringContaining("Shut-off valve: 2 pcs") as unknown,
    });
  } finally {
    Reflect.deleteProperty(navigator, "share");
  }
});

test("the whole house's list can be printed", () => {
  localStorage.setItem("buildwise:area:plumbing:counts", JSON.stringify({ shutoff_valve: 2 }));
  const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
  try {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
    print.mockImplementation(() => {
      expect(document.body.classList.contains("print-house-list")).toBe(true);
    });
    fireEvent.click(screen.getByRole("button", { name: "Print the list" }));
    expect(print).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event("afterprint"));
    expect(document.body.classList.contains("print-house-list")).toBe(false);
  } finally {
    print.mockRestore();
  }
});

test("the whole house's list is cleared only after a second press", () => {
  localStorage.setItem("buildwise:area:plumbing:counts", JSON.stringify({ shutoff_valve: 2 }));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: "Clear the whole list" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  expect(screen.getByRole("region", { name: "Your list for the whole house" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Clear the whole list" }));
  fireEvent.click(screen.getByRole("button", { name: "Yes, clear every part of the house" }));
  expect(screen.queryByRole("region", { name: "Your list for the whole house" })).toBeNull();
  expect(localStorage.getItem("buildwise:area:plumbing:counts")).toBeNull();
});

test("a part of the house says when its official pages were read", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  expect(screen.getByText("Official pages read on December 11, 2026.")).toBeDefined();
});

test("a size can be typed in feet and is kept in metres", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Porches, steps and yard/ }));
  fireEvent.click(screen.getByRole("radio", { name: "Feet" }));
  const deck = screen.getByText("Wood deck on concrete piers").closest("details");
  if (!deck) throw new Error("no deck build-up");
  const feet = { name: "Area, ft²", hidden: true };
  fireEvent.change(within(deck).getByRole("spinbutton", feet), { target: { value: "215.28" } });
  fireEvent.click(screen.getByRole("radio", { name: "Metres" }));
  expect(within(deck).getByRole("spinbutton", { name: "Area, m²", hidden: true })).toHaveProperty(
    "value",
    "20",
  );
  expect(localStorage.getItem("buildwise:units")).toBeNull();
});

test("with feet chosen, the whole house's list says lengths in feet", () => {
  localStorage.setItem("buildwise:area:floors:counts", JSON.stringify({ baseboard: 10 }));
  localStorage.setItem("buildwise:units", JSON.stringify("imperial"));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).getByText("32.81 ft")).toBeDefined();
});

test("with feet chosen, materials for a surface are said in feet too", () => {
  localStorage.setItem(
    "buildwise:area:porches-yard:measures",
    JSON.stringify({ "wood-deck": { area: 20, perimeter: 0 } }),
  );
  localStorage.setItem("buildwise:units", JSON.stringify("imperial"));
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  const list = screen.getByRole("region", { name: "Your list for the whole house" });
  expect(within(list).getByText("236.81 ft²")).toBeDefined();
});

test("a length to buy can be typed in feet", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Floors/ }));
  fireEvent.click(screen.getByRole("radio", { name: "Feet" }));
  const baseboard = screen.getByRole("spinbutton", { name: "How many: Baseboard" });
  fireEvent.change(baseboard, { target: { value: "32.81" } });
  fireEvent.click(screen.getByRole("radio", { name: "Metres" }));
  expect(screen.getByRole("spinbutton", { name: "How many: Baseboard" })).toHaveProperty(
    "value",
    "10",
  );
});

test("redoing only the kitchen floor lists no cabinets", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Kitchen/ }));
  const cabinet = { name: "How many: Kitchen base cabinet" };
  expect(screen.getByRole("spinbutton", cabinet)).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "The floor" }));
  expect(screen.queryByRole("spinbutton", cabinet)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Cabinets, counter and sink" }));
  expect(screen.getByRole("spinbutton", cabinet)).toBeDefined();
});

test("an interior door shows its items and no window build-up", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Windows and doors/ }));
  expect(screen.getByText("Window installed in a wood-frame wall")).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "An interior door" }));
  expect(screen.queryByText("Window installed in a wood-frame wall")).toBeNull();
  expect(screen.getByRole("spinbutton", { name: "How many: Door lever" })).toBeDefined();
  expect(screen.queryByRole("spinbutton", { name: "How many: Window" })).toBeNull();
});

test("a search that finds nothing says so", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "xyzzy" } });
  expect(screen.getByText(/^Nothing found/)).toBeDefined();
});

test("the renovation panel speaks Ukrainian", () => {
  renderApp("uk");
  fireEvent.click(screen.getByRole("button", { name: "Що ремонтуємо?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Підвал/ }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Підвал");
  expect(screen.getByRole("heading", { name: "Гранти" })).toBeDefined();
});

test("the bathroom lists the code rules the app checks, with their pages", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Bathroom/ }));
  expect(screen.getByRole("heading", { name: "What the app checks" })).toBeDefined();
  expect(screen.getByRole("link", { name: "9.32.3.7.(4), p. 1072" })).toBeDefined();
  expect(screen.getByText("A bathroom fan exhausts at least 25 L/s.")).toBeDefined();
});

test("the kitchen lists what it takes and opens its 3D planner", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Kitchen/ }));
  expect(screen.getByRole("heading", { name: "What you'll need" })).toBeDefined();
  expect(screen.getByText("Kitchen sink")).toBeDefined();
  expect(screen.getByRole("list", { name: "Find Kitchen sink in stores" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Plan it in 3D" }));
  expect(screen.queryByRole("complementary")).toBeNull();
});

test("the roof works out its shingles from the slope's area", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Attic and roof/ }));
  expect(screen.queryByRole("region", { name: "Shopping list", hidden: true })).toBeNull();
  const roof = screen.getByText("Asphalt shingle roof").closest("details");
  if (!roof) throw new Error("no roof build-up");
  const area = within(roof).getByRole("spinbutton", { name: "Area, m²", hidden: true });
  fireEvent.change(area, { target: { value: "100" } });
  const list = screen.getByRole("region", { name: "Shopping list", hidden: true });
  const shingles = within(list)
    .getByText("Asphalt shingles, with step flashing where the roof meets a wall")
    .closest("li");
  expect(shingles?.textContent).toContain("110 m²");
  expect(within(list).queryByText("Eavestroughs along the eaves")).toBeNull();
  const eaves = within(roof).getByRole("spinbutton", { name: "Eaves, m", hidden: true });
  fireEvent.change(eaves, { target: { value: "20" } });
  const gutter = within(list).getByText("Eavestroughs along the eaves").closest("li");
  expect(gutter?.textContent).toContain("21 m");
});

test("a shopping list can be copied to send to a store", async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  try {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
    fireEvent.click(screen.getByRole("button", { name: /^Porches, steps and yard/ }));
    const deck = screen.getByText("Wood deck on concrete piers").closest("details");
    if (!deck) throw new Error("no deck build-up");
    const area = within(deck).getByRole("spinbutton", { name: "Area, m²", hidden: true });
    fireEvent.change(area, { target: { value: "20" } });
    fireEvent.click(within(deck).getByRole("button", { name: "Copy the list", hidden: true }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Deck boards"));
    expect(
      await within(deck).findByRole("button", { name: "List copied", hidden: true }),
    ).toBeDefined();
  } finally {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

test("the attic and the roof add up to one list for the area", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Attic and roof/ }));
  const size = (title: string, value: string) => {
    const buildup = screen.getByText(title).closest("details");
    if (!buildup) throw new Error(`no build-up ${title}`);
    const area = within(buildup).getByRole("spinbutton", { name: "Area, m²", hidden: true });
    fireEvent.change(area, { target: { value } });
  };
  size("Insulated attic floor", "80");
  expect(
    screen.queryByRole("region", { name: "Everything for this part of the house" }),
  ).toBeNull();
  size("Asphalt shingle roof", "100");
  const total = screen.getByRole("region", { name: "Everything for this part of the house" });
  expect(within(total).getByText(/Loose-fill insulation/)).toBeDefined();
  expect(within(total).getByText(/Asphalt shingles/)).toBeDefined();
});

test("the bathroom's question narrows the build-ups to the shower", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Bathroom/ }));
  expect(screen.getByText("Waterproof bathroom floor on wood")).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "The shower" }));
  expect(screen.queryByText("Waterproof bathroom floor on wood")).toBeNull();
  expect(screen.getByText("Curbless shower floor")).toBeDefined();
});

test("a damp basement is told to fix the water first", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Basement/ }));
  fireEvent.click(screen.getByRole("radio", { name: "Yes, damp or water" }));
  expect(screen.getByText(/Find and fix where the water comes from/)).toBeDefined();
});

test("an area shows where its debris goes", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Bathroom/ }));
  const debris = screen.getByRole("heading", { name: "Debris and waste" });
  expect(debris.closest("details")?.textContent).toContain("12 m³");
});

test("a house from the 1970s hides the lead water line warning but keeps asbestos", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  expect(screen.queryAllByText(/a magnet won't stick/).length).toBeGreaterThan(0);
  fireEvent.change(screen.getByRole("combobox", { name: "When was the house built?" }), {
    target: { value: "from1970" },
  });
  expect(screen.queryAllByText(/a magnet won't stick/)).toHaveLength(0);
  expect(screen.queryAllByText(/^Asbestos may be in/).length).toBeGreaterThan(0);
});

test("the house's age is kept between visits", () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  fireEvent.change(screen.getByRole("combobox", { name: "When was the house built?" }), {
    target: { value: "from1970" },
  });
  cleanup();
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "What are we renovating?" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plumbing/ }));
  const age = screen.getByRole("combobox", { name: "When was the house built?" });
  expect(age instanceof HTMLSelectElement && age.value).toBe("from1970");
});

test("the heating switch offers the furnace, baseboards or both, and is kept", () => {
  renderApp();
  const heating = screen.getByRole("combobox", { name: "Heating" });
  expect(
    within(heating)
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual(["Central furnace", "Baseboards", "Furnace and baseboards"]);
  expect(heating instanceof HTMLSelectElement && heating.value).toBe("central");
  fireEvent.change(heating, { target: { value: "baseboards" } });
  cleanup();
  renderApp();
  const again = screen.getByRole("combobox", { name: "Heating" });
  expect(again instanceof HTMLSelectElement && again.value).toBe("baseboards");
});

test("the plan switches between storeys, and a room there opens in 3D", async () => {
  renderApp("uk");
  const levels = screen.getByRole("group", { name: "Поверх" });
  expect(
    within(levels)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(["Горище", "Перший поверх", "Підвал", "Ззовні"]);
  expect(
    within(levels).getByRole("button", { name: "Перший поверх" }).getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(within(levels).getByRole("button", { name: "Підвал" }));
  expect(screen.queryByText("Ванна кімната", { selector: "title" })).toBeNull();
  tapRoom("Пральня й технічна");
  expect(await screen.findByRole("button", { name: "3D bathroom" })).toBeDefined();
  expect(screen.getByRole("navigation").textContent).toContain("Пральня й технічна");
  expect(screen.queryByRole("group", { name: "Поверх" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Будинок" }));
  expect(screen.getByText("Кімната в підвалі", { selector: "title" })).toBeDefined();
});

test("the outside offers the walls and roof, the porch and the yard", async () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "Outside" }));
  for (const name of ["Outside walls and roof", "Porch", "Backyard"])
    expect(screen.getByText(name, { selector: "title" })).toBeDefined();
  tapRoom("Outside walls and roof");
  await screen.findByRole("button", { name: "3D bathroom" });
  const picker = screen.getByRole("group", {
    name: "Click the floor, the walls, the shower or anything in the room",
  });
  expect(
    within(picker)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(["Walls", "Roof", "Show pipes and wiring", "Show framing", "Room shopping list"]);
});

test("the whole storey can be seen in 3D and back on the plan", async () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "Whole floor in 3D" }));
  expect(await screen.findByRole("button", { name: "3D bathroom" })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe("Choose a room");
  fireEvent.click(screen.getByRole("button", { name: "Plan" }));
  expect(screen.getByText("Bathroom", { selector: "title" })).toBeDefined();
});

test("the first visit asks how the app will be used", () => {
  localStorage.clear();
  render(
    <I18nProvider language="en">
      <App />
    </I18nProvider>,
  );
  const chooser = screen.getByRole("dialog", { name: "How will you use BuildWise?" });
  fireEvent.click(within(chooser).getByRole("button", { name: /I'm a tradesperson/ }));
  expect(screen.queryByRole("dialog", { name: "How will you use BuildWise?" })).toBeNull();
  const year = screen.getByRole("dialog", { name: "When was the house built?" });
  fireEvent.click(within(year).getByRole("button", { name: "New house, to today's standards" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(localStorage.getItem("buildwise:mode")).toBe('"pro"');
  expect(localStorage.getItem("buildwise:house-age")).toBe('"new"');
  expect((screen.getByRole("combobox", { name: "Mode" }) as HTMLSelectElement).value).toBe("pro");
});

test("a tradesperson goes from the surface straight to the list", async () => {
  localStorage.setItem("buildwise:mode", JSON.stringify("pro"));
  localStorage.setItem("buildwise:house-age", JSON.stringify("unknown"));
  render(
    <I18nProvider language="en">
      <App />
    </I18nProvider>,
  );
  await openBathroom();
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  expect(screen.getByRole("button", { name: "Hide list" })).toBeDefined();
  expect(screen.getByRole("region", { name: "Shopping list", hidden: true })).toBeDefined();
});

test("a beginner is walked from the floor to what to buy", () => {
  localStorage.clear();
  render(
    <I18nProvider language="en">
      <App />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /I'm planning my first renovation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Not sure" }));
  const guide = screen.getByRole("complementary", { name: "Your renovation, step by step" });
  expect(within(guide).getByText("Step 1 of 5")).toBeDefined();
  fireEvent.click(within(guide).getByRole("button", { name: /^Floor/ }));
  fireEvent.click(within(guide).getByRole("button", { name: /^Living room/ }));
  expect(within(guide).getByText("Step 3 of 5")).toBeDefined();
  fireEvent.click(within(guide).getByRole("button", { name: "Next" }));
  const area = within(guide).getByRole("spinbutton", { name: "Floor area, m²" });
  expect(Number((area as HTMLInputElement).value)).toBeGreaterThan(0);
  fireEvent.change(area, { target: { value: "20" } });
  fireEvent.click(within(guide).getByRole("button", { name: "Next" }));
  expect(within(guide).getByText("Step 5 of 5")).toBeDefined();
  expect(within(guide).getByRole("region", { name: "Shopping list", hidden: true })).toBeDefined();
});

test("a beginner is walked from the kitchen walls to the paint", () => {
  render(
    <I18nProvider language="en">
      <App />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /I'm planning my first renovation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Not sure" }));
  const guide = screen.getByRole("complementary", { name: "Your renovation, step by step" });
  fireEvent.click(within(guide).getByRole("button", { name: /^Walls and paint/ }));
  const kitchen = within(guide).getByRole("button", { name: /^Kitchen/ });
  expect(kitchen.textContent).toContain("washable");
  fireEvent.click(kitchen);
  fireEvent.click(within(guide).getByRole("button", { name: "Next" }));
  const area = within(guide).getByRole("spinbutton", {
    name: "Wall area less doors and windows, m²",
  });
  expect(Number((area as HTMLInputElement).value)).toBeGreaterThan(0);
  fireEvent.click(within(guide).getByRole("button", { name: "Next" }));
  expect(within(guide).getByText(/the litres follow that maker's data sheet/)).toBeDefined();
  expect(within(guide).getByRole("region", { name: "Shopping list", hidden: true })).toBeDefined();
});

test("a surface shows the layers only once the start menu knows the year", async () => {
  renderApp();
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  const inside = screen.getByRole("region", { name: "What's inside now" });
  expect(within(inside).getByText(/in the menu at the top/)).toBeDefined();
  expect(within(inside).queryByRole("combobox")).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Year built" }), {
    target: { value: "before1960" },
  });
  expect(
    within(inside).getByText("Floor between storeys of a house built before 1960"),
  ).toBeDefined();
  const layers = within(inside).getByRole("list", { name: "Layers, from one face to the other" });
  expect(within(layers).getAllByRole("listitem")).toHaveLength(5);
  expect(within(layers).getByText("Plank subfloor")).toBeDefined();
  expect(within(inside).getByText(/not checked against a source yet/)).toBeDefined();
  const joists = within(inside).getByText("Floor joists").closest("div");
  expect(joists?.textContent).toContain("400 mm apart");
  expect(localStorage.getItem("buildwise:house-age")).toBe('"before1960"');
});

test("a new house shows today's layers", async () => {
  localStorage.setItem("buildwise:mode", JSON.stringify("beginner"));
  localStorage.setItem("buildwise:house-age", JSON.stringify("new"));
  render(
    <I18nProvider language="en">
      <App />
    </I18nProvider>,
  );
  await openBathroom();
  fireEvent.click(screen.getByRole("button", { name: "Floor" }));
  const inside = screen.getByRole("region", { name: "Layers of a new house" });
  expect(
    within(inside).getByText("Floor between storeys of a new house built to today's standards"),
  ).toBeDefined();
  expect(within(inside).getByText(/not checked against the code yet/)).toBeDefined();
  expect(within(inside).getByText(/National Building Code of Canada 2020/)).toBeDefined();
  const subfloor = within(inside).getByText("Subfloor").closest("div");
  expect(subfloor?.textContent).toContain("15.5 mm");
  const link = within(inside).getByRole("link", { name: "Table 9.23.15.5.-A, p. 971" });
  expect(link.getAttribute("href")).toContain("#page=971");
});
