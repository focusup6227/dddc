"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireFullStaff, requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cancelBookingWithRefund } from "@/lib/bookings.server";
import { enumerateDates, processWaitlist } from "@/lib/waitlist.server";
import type { Booking, CheckIn } from "@/lib/supabase/types";

export async function checkInBooking(formData: FormData) {
  const { userId } = await requireStaff();
  const booking_id = String(formData.get("booking_id") ?? "");
  if (!booking_id) return;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("check_ins")
    .select("*")
    .eq("booking_id", booking_id)
    .maybeSingle<CheckIn>();

  if (existing) {
    await supabase
      .from("check_ins")
      .update({ checked_in_at: new Date().toISOString(), checked_in_by: userId })
      .eq("booking_id", booking_id);
  } else {
    await supabase.from("check_ins").insert({
      booking_id,
      checked_in_at: new Date().toISOString(),
      checked_in_by: userId,
    });
  }

  await supabase.from("bookings").update({ status: "checked_in" }).eq("id", booking_id);
  revalidatePath("/staff");
}

export async function checkOutBooking(formData: FormData) {
  const { userId } = await requireStaff();
  const booking_id = String(formData.get("booking_id") ?? "");
  if (!booking_id) return;

  const supabase = await createClient();
  await supabase
    .from("check_ins")
    .update({ checked_out_at: new Date().toISOString(), checked_out_by: userId })
    .eq("booking_id", booking_id);

  await supabase.from("bookings").update({ status: "checked_out" }).eq("id", booking_id);
  revalidatePath("/staff");
}

export async function addDogNote(formData: FormData) {
  const { userId } = await requireStaff();
  const dog_id = String(formData.get("dog_id") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const booking_id = String(formData.get("booking_id") ?? "") || null;
  if (!dog_id || !note) return;

  const supabase = await createClient();
  await supabase.from("dog_notes").insert({
    dog_id,
    note,
    author_id: userId,
    booking_id,
  });
  revalidatePath(`/staff/dogs/${dog_id}`);
}

export async function staffCancelBooking(formData: FormData) {
  const { userId } = await requireFullStaff();
  const id = String(formData.get("booking_id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim() || null;
  if (!id) return;

  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", id)
    .maybeSingle<Booking>();
  if (!booking) return;

  await cancelBookingWithRefund({ booking, actorId: userId, actorRole: "staff", reason });

  // Offer the freed spot to the next person waiting on those dates.
  try {
    await processWaitlist(
      booking.service_kind,
      enumerateDates(booking.service_date, booking.service_end_date),
    );
  } catch (e) {
    console.error("[waitlist] process after staff cancel failed", e);
  }

  revalidatePath("/staff/bookings");
  revalidatePath("/staff");
  revalidatePath(`/staff/dogs/${booking.dog_id}`);
  revalidatePath(`/staff/customers/${booking.customer_id}`);
}

/**
 * Admin-only soft delete. Dogs are referenced by bookings, notes, incidents,
 * and recurring plans (with cascading FKs), so we never hard delete — flipping
 * `active` to false removes the dog from every active list (staff dogs,
 * customer booking flows, incident pickers) while preserving its history.
 */
export async function archiveDog(formData: FormData) {
  await requireFullStaff();
  const dog_id = String(formData.get("dog_id") ?? "");
  if (!dog_id) return;

  const supabase = await createClient();
  const { data: dog } = await supabase
    .from("dogs")
    .select("owner_id")
    .eq("id", dog_id)
    .maybeSingle<{ owner_id: string }>();

  await supabase.from("dogs").update({ active: false }).eq("id", dog_id);

  revalidatePath("/staff/dogs");
  if (dog?.owner_id) revalidatePath(`/staff/customers/${dog.owner_id}`);
  redirect("/staff/dogs");
}

export async function updateStaffNotes(formData: FormData) {
  await requireFullStaff();
  const dog_id = String(formData.get("dog_id") ?? "");
  const staff_notes = String(formData.get("staff_notes") ?? "");
  if (!dog_id) return;

  const supabase = await createClient();
  await supabase.from("dogs").update({ staff_notes }).eq("id", dog_id);
  revalidatePath(`/staff/dogs/${dog_id}`);
}
