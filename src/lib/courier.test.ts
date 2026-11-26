import { describe, expect, it } from "vitest";
import { parseCourierRate } from "./courier";

describe("parseCourierRate", () => {
  it("chooses the cheapest route quote and converts rands to cents", () => {
    expect(
      parseCourierRate({
        rates: [
          { id: 23, service_name: "Express", total_price: 182.5 },
          { id: 11, service_name: "Economy", total_price: 94.99 },
        ],
      }),
    ).toEqual({ deliveryCents: 9499, serviceName: "Economy", reference: "11" });
  });

  it("does not invent a price when the courier returns no usable rates", () => {
    expect(parseCourierRate({ rates: [] })).toBeNull();
    expect(parseCourierRate({ message: "No rates" })).toBeNull();
  });
});