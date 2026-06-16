"use client";

import { archiveDog } from "../../actions";

export default function ArchiveDogButton({
  dogId,
  dogName,
}: {
  dogId: string;
  dogName: string;
}) {
  return (
    <form action={archiveDog}>
      <input type="hidden" name="dog_id" value={dogId} />
      <button
        type="submit"
        className="btn-danger text-xs"
        onClick={(e) => {
          if (
            !confirm(
              `Delete ${dogName}?\n\nThis removes the dog from all active lists. Past bookings, notes, and incidents are kept on file.`,
            )
          ) {
            e.preventDefault();
          }
        }}
      >
        Delete dog
      </button>
    </form>
  );
}
