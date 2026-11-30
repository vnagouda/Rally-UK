import { Redirect } from "expo-router";

export default function VenueRedirect() {
  return <Redirect href={"/venue/ven_wrfc" as any} />;
}
