import { notFound } from "next/navigation";

/** Every address without a page gets the 404 page of its language. */
export default function MissingPage() {
  notFound();
}
