import { Link, Stack } from "expo-router";
import { Screen, Tx } from "../components/ui";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <Screen className="items-center justify-center gap-4 px-8">
        <Tx weight="xbold" style={{ fontSize: 20 }}>
          This screen doesn't exist.
        </Tx>
        <Link href="/home">
          <Tx tone="blue" weight="bold" style={{ fontSize: 14 }}>
            Go to home screen!
          </Tx>
        </Link>
      </Screen>
    </>
  );
}
