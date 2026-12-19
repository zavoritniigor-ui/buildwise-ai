import { describe, expect, it } from "vitest";
import {
  KNOWLEDGE,
  fieldCitations,
  findItem,
  methodsOf,
  typesForSpot,
  roomsOf,
  typesFor,
  typesOfItem,
  zonesOf,
} from "./knowledge";

const ids = (types: { id: string }[]) => types.map((t) => t.id);

describe("materials by use", () => {
  it("sorts every sealant into a type that names its items and sources", () => {
    const group = KNOWLEDGE.applications.groups.find((g) => g.id === "sealants");
    expect(group?.types.length).toBe(16);
    for (const type of group?.types ?? []) {
      for (const item of type.items) expect(findItem(item), `${type.id}: ${item}`).toBeDefined();
      expect(type.notFor.length, type.id).toBeGreaterThan(0);
      expect(Object.keys(type.sources).length, type.id).toBeGreaterThan(0);
    }
  });

  it("offers only the types made for a shower in a bathroom", () => {
    const shower = ids(typesFor("sealants", { room: "bathroom", zone: "shower" }));
    expect(shower).toEqual(expect.arrayContaining(["sanitary_silicone", "acetoxy_silicone"]));
    expect(shower).not.toContain("acrylic_caulk");
    expect(shower).not.toContain("fire_stop_sealant");
    expect(shower).not.toContain("low_expansion_foam");
  });

  it("finds the fire stop for a pipe through a basement wall, beside the foams", () => {
    const holes = ids(typesFor("sealants", { room: "basement", zone: "penetrations" }));
    expect(holes).toEqual(
      expect.arrayContaining(["fire_stop_sealant", "fire_block_foam", "gap_filling_foam"]),
    );
  });

  it("lists only the rooms and spots some type is used in", () => {
    expect(roomsOf("sealants")).toContain("bathroom");
    expect(zonesOf("sealants", "roof")).toEqual(
      expect.arrayContaining(["roof_flashing", "gutters"]),
    );
    expect(zonesOf("sealants", "roof")).not.toContain("shower");
    expect(typesFor("no-such-group")).toEqual([]);
  });

  it("cites the maker's sheet and page, and leaves a field without a source as an estimate", () => {
    const sanitary = typesFor("sealants").find((t) => t.id === "sanitary_silicone");
    if (!sanitary) throw new Error("missing type");
    const cited = fieldCitations(sanitary, "limits");
    expect(cited[0]?.publisher).toBe("GE Sealants (Henkel)");
    expect(cited[0]?.pages).toEqual([2]);
    expect(cited[0]?.url).toMatch(/#page=2$/);
    expect(fieldCitations(sanitary, "placement")).toEqual([]);
  });

  it("shows an item's type on the item", () => {
    expect(ids(typesOfItem("silicone_sealant"))).toEqual(["sanitary_silicone"]);
    expect(typesOfItem("toilet")).toEqual([]);
  });

  it("keeps the figures it cites to the maker's sheet for the aquarium silicone", () => {
    const aquarium = typesFor("sealants", { zone: "aquarium" });
    expect(ids(aquarium)).toEqual(["aquarium_silicone"]);
    expect(aquarium[0]?.limits.join(" ")).toContain("48 hours");
  });
});

describe("fillers by use", () => {
  it("keeps every filler out of the shower and offers drywall compounds for walls", () => {
    expect(typesFor("fillers", { room: "bathroom", zone: "shower" })).toEqual([]);
    const walls = ids(typesFor("fillers", { room: "basement", zone: "walls" }));
    expect(walls).toEqual(
      expect.arrayContaining(["spackling", "all_purpose_compound", "setting_compound"]),
    );
  });

  it("cites a sheet without page numbers as a whole", () => {
    const setting = typesFor("fillers").find((t) => t.id === "setting_compound");
    if (!setting) throw new Error("missing type");
    const [cited] = fieldCitations(setting, "limits");
    expect(cited?.pages).toEqual([]);
    expect(cited?.url).not.toMatch(/#page=/);
  });
});

describe("concrete mixes by use", () => {
  it("offers type S mortar for the foundation and a fast mix for posts", () => {
    const walls = ids(typesFor("concrete", { room: "foundation", zone: "walls" }));
    expect(walls).toEqual(expect.arrayContaining(["mortar_type_s", "parging_mix"]));
    expect(walls).not.toContain("mortar_type_n");
    const posts = ids(typesFor("concrete", { room: "deck", zone: "posts" }));
    expect(posts).toEqual(expect.arrayContaining(["fast_setting_concrete", "concrete_mix"]));
  });

  it("shows both mortar types on the mortar mix item", () => {
    expect(ids(typesOfItem("mortar_mix"))).toEqual(["mortar_type_s", "mortar_type_n"]);
  });
});

describe("adhesives and grouts by use", () => {
  it("offers grouts and mortars for a shower but no drywall glue", () => {
    const shower = ids(typesFor("adhesives", { room: "bathroom", zone: "shower" }));
    expect(shower).toEqual(
      expect.arrayContaining(["modified_thinset", "epoxy_grout", "unsanded_grout"]),
    );
    expect(shower).not.toContain("drywall_adhesive");
  });

  it("shows the three cement grouts on the tile grout item", () => {
    expect(ids(typesOfItem("tile_grout"))).toEqual([
      "sanded_grout",
      "unsanded_grout",
      "fast_setting_grout",
    ]);
  });
});

describe("bathroom tile by use", () => {
  it("offers tile for a shower floor but no vinyl plank", () => {
    const shower = ids(typesFor("tile", { room: "bathroom", zone: "shower" }));
    expect(shower).toEqual(expect.arrayContaining(["porcelain_tile", "glass_tile"]));
    expect(shower).not.toContain("rigid_vinyl_plank");
  });

  it("cites the glass tile guide by page", () => {
    const [glass] = typesOfItem("glass_tile");
    if (!glass) throw new Error("missing type");
    expect(fieldCitations(glass, "apply")[0]?.pages).toEqual([1, 2, 3]);
  });
});

describe("paints by use", () => {
  it("lists only the paints that can be sprayed when a sprayer is picked", () => {
    const sprayed = ids(typesFor("paints", { tool: "hvlp" }));
    expect(sprayed).toEqual(["waterborne_alkyd_enamel"]);
    expect(methodsOf("paints", { room: "garage" })).toEqual(["brush", "roller"]);
  });

  it("offers a bathroom paint for bathroom walls but no exterior paint", () => {
    const walls = ids(typesFor("paints", { room: "bathroom", zone: "walls" }));
    expect(walls).toContain("bathroom_paint");
    expect(walls).not.toContain("exterior_acrylic_paint");
  });

  it("has no way of applying for groups that list none", () => {
    expect(methodsOf("concrete")).toEqual([]);
  });
});

describe("membranes and insulation by use", () => {
  it("offers the shower membranes for a shower but no housewrap", () => {
    const shower = ids(typesFor("membranes", { room: "bathroom", zone: "shower" }));
    expect(shower).toEqual(["sheet_shower_membrane", "liquid_waterproofing"]);
  });

  it("lists the roof underlayment on the roof deck", () => {
    expect(ids(typesFor("membranes", { zone: "roof_deck" }))).toEqual(["ice_water_underlayment"]);
  });
});

describe("boards, floors and roofing by use", () => {
  it("offers floors for a basement but not solid hardwood", () => {
    const basement = ids(typesFor("boards_floors_roofing", { room: "basement", zone: "floor" }));
    expect(basement).toEqual(["engineered_hardwood_floor", "water_resistant_laminate"]);
  });
});

describe("wood, pipes, cables and ventilation by use", () => {
  it("offers only ground-contact wood and fasteners for posts", () => {
    expect(ids(typesFor("wood_pipes_cables", { zone: "posts" }))).toEqual([
      "treated_wood_ground_contact",
      "treated_wood_fasteners",
    ]);
  });

  it("shows the bath fan type on the fan item", () => {
    expect(ids(typesOfItem("bathroom_exhaust_fan"))).toEqual(["bath_exhaust_ducting"]);
  });
});

describe("materials for a spot in the repair guide", () => {
  const spot = (room: string, zone: string) =>
    typesForSpot(room, zone).flatMap((found) => ids(found.types));

  it("offers tile and laminate for a bathroom floor but no exterior paint", () => {
    const floor = spot("bathroom", "floor");
    expect(floor).toEqual(expect.arrayContaining(["porcelain_tile", "water_resistant_laminate"]));
    expect(floor).not.toContain("exterior_acrylic_paint");
  });

  it("offers outside paint and housewrap for the facade walls", () => {
    const walls = spot("facade", "walls");
    expect(walls).toEqual(expect.arrayContaining(["exterior_acrylic_paint", "house_wrap"]));
    expect(walls).not.toContain("bathroom_paint");
  });

  it("leaves out groups with nothing for the spot", () => {
    expect(typesForSpot("nowhere", "floor")).toEqual([]);
  });
});
