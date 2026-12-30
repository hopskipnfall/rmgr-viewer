import { createPlayer } from "./player";
// Vite fingerprints the screenshot when building the Pages site.
const screenshot = document.querySelector<HTMLImageElement>(".screenshot img")!;
for (const link of document.querySelectorAll<HTMLAnchorElement>("figure a")) {
  link.href = screenshot.src;
}

const load = createPlayer();
const picker = document.querySelector<HTMLInputElement>("#picker")!;
const reset = document.querySelector<HTMLButtonElement>("#reset")!;
const label = document.querySelector<HTMLElement>("#label")!;
const demo = new URL("demo.rmgr", location.href).href;
function show(file?: File) {
  reset.hidden = !file;
  label.hidden = !!file;
  return load(file ?? demo, { autoplay: !file });
}
document.getElementById("open")!.onclick = () => picker.click();
picker.onchange = () => {
  const file = picker.files?.[0];
  if (file) void show(file);
  picker.value = "";
};
reset.onclick = () => void show();
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  const files = e.dataTransfer?.files;
  if (files?.length !== 1 || !files[0]!.name.toLowerCase().endsWith(".rmgr")) {
    window.alert("Drop one .rmgr recording at a time.");
    return;
  }
  void show(files[0]!);
};
void show();

const form = document.querySelector("form")!;
const url = form.querySelector("input")!;
const output = form.querySelector("output")!;
const code = form.querySelector("textarea")!;
document.getElementById("origin")!.textContent = location.origin;
url.value = demo;
url.oninput = () => {
  output.textContent = "";
  code.hidden = true;
};
form.onsubmit = async (e) => {
  e.preventDefault();
  const source = new URL(url.value);
  if (
    source.username ||
    source.password ||
    (source.protocol !== "https:" && source.origin !== location.origin)
  ) {
    output.textContent = "Use an HTTPS URL without credentials.";
    return;
  }
  const embed = new URL("embed.html", location.href);
  embed.searchParams.set("src", source.href);
  code.value = `<iframe title="Smash 64 replay" src="${embed.href}" width="800" height="450" style="width:100%;height:auto;aspect-ratio:16/9;border:0" loading="lazy" allowfullscreen></iframe>`;
  code.hidden = false;
  try {
    await navigator.clipboard.writeText(code.value);
    output.textContent = "Iframe copied.";
  } catch {
    code.select();
    output.textContent = "Select and copy the iframe below.";
  }
};
