export interface DtiReference {
  name: string;
  brand: string;
  size: string;
  /** DTI suggested retail price in PHP. */
  srp: number;
  sourceName: string;
  sourceUrl: string;
  /** ISO date the SRP was published or checked. */
  asOf: string | null;
}

export interface FairPrice {
  average: number;
  count: number;
  /** Null when the PRIC price isn't below the average. */
  percentCheaper: number | null;
  references: DtiReference[];
}

export interface ProductItem {
  id: number;
  name: string;
  description: string;
  image: string;
  /** Price in PHP. */
  price: number;
  stock: number;
  /** True when stock is at or below the product's low-stock level. */
  lowStock: boolean;
  fairPrice?: FairPrice | null;
  rating?: { average: number; count: number };
}

export const BRAND_LOGO =
  "https://res.cloudinary.com/dxnb2ozgw/image/upload/v1791348338/cd304fcc-7a4f-468c-a885-9ccc263d8d3c.png";