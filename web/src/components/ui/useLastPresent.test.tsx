// @vitest-environment jsdom

import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLastPresent } from "./useLastPresent";

describe("useLastPresent", () => {
  it("returns the value while present and the last present value after it goes null", () => {
    const { result, rerender } = renderHook(({ value }: { value: string | null }) => useLastPresent(value), {
      initialProps: { value: null as string | null },
    });
    expect(result.current).toBeNull();
    rerender({ value: "first" });
    expect(result.current).toBe("first");
    rerender({ value: null });
    expect(result.current).toBe("first");
    rerender({ value: "second" });
    expect(result.current).toBe("second");
    rerender({ value: null });
    expect(result.current).toBe("second");
  });
});
