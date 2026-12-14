"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { FaAngleLeft } from "react-icons/fa";
import { CheckoutBike } from "@/utils/getBike";
import useSessionStorage from "@/utils/useSessionStorage";
import { itemSubtotal } from "@/app/lib/cart";
import { formatDate } from "@/app/lib/dates";

const isSameItem = (a: CheckoutBike, b: CheckoutBike) =>
  a.bike_id === b.bike_id && a.orderType === b.orderType;

// Display products in shopping cart
function Product({
  bike,
  handleQuantityChange,
  handleDelete,
}: {
  bike: CheckoutBike;
  handleQuantityChange: (item: CheckoutBike, newQuantity: number) => void;
  handleDelete: (item: CheckoutBike) => void;
}) {
  const isRental = bike.orderType === "rent";

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newQuantity = parseInt(event.target.value, 10);
    handleQuantityChange(bike, newQuantity);
  };

  const handleOnClick = () => {
    handleDelete(bike);
  };

  const subtotal = itemSubtotal(bike);

  return (
    <div className="flex w-full md:w-[750px] bg-[hsl(var(--surface))] mb-8 p-6 rounded-2xl shadow-md items-center">
      {/* Product Image */}
      <div className="flex-shrink-0 mr-6">
        <Image
          src={bike.image || "/img/placeholder.png"}
          alt={bike.name}
          unoptimized
          width={100}
          height={100}
          style={{ objectFit: "contain" }}
          className="rounded-lg bg-background border border-border p-2"
        />
      </div>
      {/* Product Details */}
      <div className="flex flex-1 flex-col md:flex-row md:items-center w-full justify-between gap-4">
        {/* Name */}
        <div className="min-w-[120px] flex-1">
          <p className="font-bold text-lg text-[hsl(var(--text-primary))] mb-1">
            {bike.name}
          </p>
          {isRental && bike.rentalStart && bike.rentalEnd && (
            <p className="text-sm text-[hsl(var(--text-secondary))]">
              {formatDate(bike.rentalStart)} – {formatDate(bike.rentalEnd)}
            </p>
          )}
          {isRental && bike.rentalQuote && bike.rentalQuote.discount > 0 && (
            <p className="text-xs text-status-success-text">
              {Math.round(bike.rentalQuote.discountRate * 100)}% long rental discount
            </p>
          )}
          {isRental && bike.rentalQuote && bike.rentalQuote.surcharge > 0 && (
            <p className="text-xs text-status-warning-text">
              High demand on {bike.rentalQuote.highDemandDays} day
              {bike.rentalQuote.highDemandDays > 1 ? "s" : ""} (+20%)
            </p>
          )}
        </div>
        {/* Price */}
        <div className="min-w-[100px] text-[hsl(var(--text-primary))] text-center">
          <p className="text-sm font-semibold mb-1 text-[hsl(var(--text-primary))]">
            Price
          </p>
          <p>
            {isRental
              ? `CA $${(bike.rental_rate ?? 0).toFixed(2)}/day`
              : `CA $${bike.sell_price.toFixed(2)}`}
          </p>
        </div>
        {/* Quantity */}
        <div className="min-w-[100px] text-center">
          <p className="text-sm font-semibold mb-1 text-[hsl(var(--text-primary))]">
            Quantity
          </p>
          {isRental ? (
            <div className="text-[hsl(var(--text-primary))]">
              <p>{bike.quantity}</p>
              <Link
                href={`/products/${bike.bike_id}?rental=true`}
                className="text-xs text-text-link underline"
              >
                Edit
              </Link>
            </div>
          ) : (
            <input
              type="number"
              value={bike.quantity}
              min={1}
              max={bike.amount_stocked}
              className="border border-[hsl(var(--border))] rounded-lg p-2 w-16 text-center bg-[hsl(var(--surface))] text-[hsl(var(--text-primary))] focus:ring-2 focus:ring-[hsl(var(--border-focus))] focus:border-[hsl(var(--border-focus))]"
              onChange={handleInputChange}
            />
          )}
        </div>
        {/* Subtotal */}
        <div className="min-w-[100px] text-center">
          <p className="text-sm font-semibold mb-1 text-[hsl(var(--text-primary))]">
            Subtotal
          </p>
          <p className="text-[hsl(var(--text-primary))]">
            CA${subtotal.toFixed(2)}
          </p>
        </div>
        {/* Delete Button */}
        <div className="min-w-[80px] text-center">
          <button
            className="text-status-error underline"
            onClick={handleOnClick}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ShoppingCartPage() {
  const cartText = useSessionStorage("cart");
  const [cart, setCart] = useState<CheckoutBike[]>([]);

  useEffect(() => {
    if (cartText) {
      setCart(JSON.parse(cartText));
    }
  }, [cartText]);

  const subtotal = cart.reduce((sum, bike) => sum + itemSubtotal(bike), 0);

  let shipping = 10; // Fixed shipping cost for now
  let total = subtotal + shipping;

  const saveCart = (updatedCart: CheckoutBike[]) => {
    setCart(updatedCart);
    sessionStorage.setItem("cart", JSON.stringify(updatedCart));

    // Dispatch custom event for same-window updates
    window.dispatchEvent(
      new CustomEvent("sessionStorageChange", {
        detail: { key: "cart", value: JSON.stringify(updatedCart) },
      })
    );
  };

  const handleQuantityChange = (target: CheckoutBike, newQuantity: number) => {
    saveCart(
      cart.map((item) =>
        isSameItem(item, target) ? { ...item, quantity: newQuantity } : item
      )
    );
  };

  const handleDelete = (target: CheckoutBike) => {
    saveCart(cart.filter((item) => !isSameItem(item, target)));
  };

  if (cart.length === 0) {
    return (
      <div className="flex flex-col items-center min-h-screen bg-[hsl(var(--background))]">
        <main className="w-full p-16">
          <h1 className="text-center mb-10 md:text-4xl text-3xl lg:leading-normal leading-normal font-bold text-[hsl(var(--text-primary))]">
            Your Shopping Cart
          </h1>
          <div className="text-center">
            <p className="text-[hsl(var(--text-primary))] mb-8">
              Your cart is empty
            </p>
            <Link
              href="/"
              className="bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] flex items-center justify-center gap-4 pr-4 w-52 h-12 mb-12 rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))]"
            >
              <FaAngleLeft
                size={24}
                className="text-[hsl(var(--btn-primary-text))]"
              />
              Continue Shopping
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center min-h-screen bg-[hsl(var(--background))]">
      <main className="w-full p-16">
        <h1 className="text-center mb-10 md:text-4xl text-3xl lg:leading-normal leading-normal font-bold text-[hsl(var(--text-primary))]">
          Your Shopping Cart
        </h1>
        <div className="flex flex-col md:flex-row pb-8 justify-center">
          <div className="flex flex-col md:mr-10">
            {cart.map((bike) => (
              <Product
                key={`${bike.bike_id}-${bike.orderType}`}
                bike={bike}
                handleQuantityChange={handleQuantityChange}
                handleDelete={handleDelete}
              />
            ))}

            <Link
              href="/"
              className="bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] flex items-center justify-center gap-4 pr-4 w-52 h-12 mb-12 rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))] mx-auto"
            >
              <FaAngleLeft
                size={24}
                className="text-[hsl(var(--btn-primary-text))]"
              />
              Continue Shopping
            </Link>
          </div>

          <div className="bg-[hsl(var(--surface))] p-8 rounded-lg shadow-md h-fit">
            <h2 className="font-bold mb-6 text-lg text-[hsl(var(--text-primary))]">
              Cart Summary
            </h2>
            <p className="text-[hsl(var(--text-primary))] mb-6">
              Shipping and tax are determined based on your selected option.
            </p>
            <div className="flex mb-6 justify-between text-[hsl(var(--text-primary))]">
              <p>Subtotal</p>
              <p>CA${subtotal.toFixed(2)}</p>
            </div>
            <div className="flex mb-6 justify-between text-[hsl(var(--text-primary))]">
              <p>Shipping</p>
              <p>CA${shipping.toFixed(2)}</p>
            </div>
            <hr className="border-[hsl(var(--border))]" />
            <div className="flex my-6 justify-between font-bold text-[hsl(var(--text-primary))]">
              <h3>Order Total</h3>
              <h3>CA${total.toFixed(2)}</h3>
            </div>

            <Link href="/checkout">
              <button className="bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] w-full h-11 mb-10 rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))]">
                Secure Checkout
              </button>
            </Link>
            <h2 className="font-bold mb-4 text-lg text-[hsl(var(--text-primary))]">
              Discount
            </h2>
            <p className="text-[hsl(var(--text-primary))] mb-3">
              Enter code for discount.
            </p>
            <input
              type="text"
              placeholder="Enter code"
              className="border border-[hsl(var(--border))] rounded-md p-2 mb-6 w-full bg-[hsl(var(--surface))] text-[hsl(var(--text-primary))] focus:ring-2 focus:ring-[hsl(var(--border-focus))] focus:border-[hsl(var(--border-focus))]"
            />
            <button className="bg-[hsl(var(--btn-primary))] text-[hsl(var(--btn-primary-text))] w-full h-11 rounded-2xl hover:bg-[hsl(var(--btn-primary-hover))]">
              Apply
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}