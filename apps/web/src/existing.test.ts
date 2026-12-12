import { describe, expect, test } from "vitest";
import { existingSection, sectionKindOf } from "./knowledge";

describe("what is inside an older house", () => {
  test("each surface shows the part of the house it belongs to", () => {
    expect(sectionKindOf("living", "walls")).toBe("exterior-wall");
    expect(sectionKindOf("facade", "walls")).toBe("exterior-wall");
    expect(sectionKindOf("bathroom", "floor")).toBe("floor");
    expect(sectionKindOf("attic", "floor")).toBe("attic");
    expect(sectionKindOf("facade", "roof")).toBe("roof");
    // a basement stands on concrete, which these wood-frame sections don't cover
    expect(sectionKindOf("family", "walls")).toBeUndefined();
    expect(sectionKindOf("utility", "floor")).toBeUndefined();
    expect(sectionKindOf("bathroom", "shower")).toBeUndefined();
  });

  test("an unknown year shows nothing, a known one shows its layers with the framing", () => {
    expect(existingSection("unknown", "floor")).toBeUndefined();
    const old = existingSection("before1960", "exterior-wall");
    expect(old?.layers[0]?.label).toBe("Plaster on wood lath");
    const recent = existingSection("after1990", "exterior-wall");
    const studs = recent?.layers.find((layer) => layer.role === "structure");
    expect(studs?.thicknessMm).toBe(140);
  });
});
