import type { RequestHandler } from "express";
import { z } from "zod";

import { Product } from "../database/models/product.model";
import { productFeedback } from "../services/feedback.service";
import { getPublicProduct, listPublicProducts } from "../services/products.service";
import { HttpError } from "../utils/httpError";
import { parseQuery } from "../utils/parseQuery";

const idOf = (raw: unknown) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, "Product not found");
  return id;
};

export const listProducts: RequestHandler = async (_req, res) => {
  res.json({ products: await listPublicProducts() });
};

export const getProduct: RequestHandler = async (req, res) => {
  const product = await getPublicProduct(idOf(req.params.id));
  if (!product) throw new HttpError(404, "Product not found");
  res.json({ product });
};

const pageQuery = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1) });

export const listProductFeedback: RequestHandler = async (req, res) => {
  const id = idOf(req.params.id);
  const { page } = parseQuery(pageQuery, req.query);
  if (!(await Product.exists({ productId: id, deletedAt: null, published: true }))) {
    throw new HttpError(404, "Product not found");
  }
  res.json(await productFeedback(id, page));
};