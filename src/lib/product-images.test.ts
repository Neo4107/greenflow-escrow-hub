import { describe, expect, it } from "vitest";
import { getOwnedProductImagePaths } from "./product-images.server";

describe("getOwnedProductImagePaths", () => {
  it("signs only photo paths belonging to each listing's seller", () => {
    const products = [
      {
        seller_id: "seller-a",
        images: ["user-a/cover.jpg", "user-b/private.jpg", "https://cdn.example/item.jpg"],
      },
      { seller_id: "seller-b", images: ["user-b/cover.jpg"] },
    ];

    expect(
      getOwnedProductImagePaths(
        products,
        new Map([
          ["seller-a", "user-a"],
          ["seller-b", "user-b"],
        ]),
      ),
    ).toEqual(["user-a/cover.jpg", "user-b/cover.jpg"]);
  });
});