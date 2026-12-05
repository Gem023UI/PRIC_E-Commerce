import type { Metadata } from "next";

import ProductPage from "@/features/products/ProductPage";

export const metadata: Metadata = { title: "Product | PRIC-MPC" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProductPage id={Number(id)} />;
}