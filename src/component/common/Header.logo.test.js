import { pickHeaderLogo } from "./Header";
import { DEFAULT_BRANDING_ASSET_URLS as D } from "../../constants/brandingAssets";

jest.mock("../profile/MemberSearch", () => () => null);

describe("pickHeaderLogo (light top bar)", () => {
  it("uses the tenant's standard logo", () => {
    expect(pickHeaderLogo({ logoUrl: "https://cdn/x/logo.png", logoDarkUrl: "https://cdn/x/dark.png" })).toEqual({ src: "https://cdn/x/logo.png", onBrand: false });
  });
  it("uses a custom dark logo on a brand chip when the standard one is only the placeholder", () => {
    expect(pickHeaderLogo({ logoUrl: D.logoUrl, logoDarkUrl: "https://cdn/x/dark.png" })).toEqual({ src: "https://cdn/x/dark.png", onBrand: true });
    expect(pickHeaderLogo({ logoDarkUrl: "https://cdn/x/dark.png" })).toEqual({ src: "https://cdn/x/dark.png", onBrand: true });
  });
  it("falls back to the default logo", () => {
    expect(pickHeaderLogo({ logoUrl: D.logoUrl, logoDarkUrl: D.logoDarkUrl })).toEqual({ src: D.logoUrl, onBrand: false });
    expect(pickHeaderLogo(undefined)).toEqual({ src: undefined, onBrand: false });
  });
});
