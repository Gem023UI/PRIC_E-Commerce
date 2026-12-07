import { Order } from "../database/models/order.model";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type OrderAnalytics = {
  orders: number;
  itemsBought: number;
  totalSpent: number;
  couponsUsed: number;
  totalSaved: number;
  favoriteProduct: { id: number; name: string; image: string; units: number } | null;
};

/** Spending summary for one customer. Cancelled orders are left out (they don't consume coupons either). */
export async function getOrderAnalytics(email: string): Promise<OrderAnalytics> {
  const match = { email, status: { $ne: "cancelled" } };

  const [totals, favorite] = await Promise.all([
    Order.aggregate<{
      orders: number;
      items: number;
      spent: number;
      couponsUsed: number;
      saved: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          items: { $sum: "$itemCount" },
          spent: { $sum: "$total" },
          couponsUsed: {
            $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$couponCode", ""] } }, 0] }, 1, 0] },
          },
          saved: { $sum: { $ifNull: ["$discountTotal", 0] } },
        },
      },
    ]),
    Order.aggregate<{ _id: number; name: string; image: string; units: number }>([
      { $match: match },
      { $sort: { createdAt: -1 } }, // so $first below is the most recent name and image
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          image: { $first: "$items.image" },
          units: { $sum: "$items.quantity" },
          last: { $max: "$createdAt" },
        },
      },
      { $sort: { units: -1, last: -1 } },
      { $limit: 1 },
    ]),
  ]);

  const t = totals[0];
  const fav = favorite[0];

  return {
    orders: t?.orders ?? 0,
    itemsBought: t?.items ?? 0,
    totalSpent: round2(t?.spent ?? 0),
    couponsUsed: t?.couponsUsed ?? 0,
    totalSaved: round2(t?.saved ?? 0),
    favoriteProduct: fav ? { id: fav._id, name: fav.name, image: fav.image ?? "", units: fav.units } : null,
  };
}