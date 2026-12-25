import { createPlayer } from "./player";
const load = createPlayer();
void load(new URLSearchParams(location.search).get("src") ?? "");
