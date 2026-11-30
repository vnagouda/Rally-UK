import { Redirect, useLocalSearchParams } from "expo-router";

export default function SlotsRedirect() {
  const { facilityId } = useLocalSearchParams<{ facilityId?: string }>();
  return <Redirect href={`/venue/ven_wrfc/slots${facilityId ? `?facilityId=${facilityId}` : ""}` as any} />;
}
