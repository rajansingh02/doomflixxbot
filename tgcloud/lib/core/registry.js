
const modules = [];

export function registerModule(feature) {
  if (!feature?.name || typeof feature.handle !== "function") {
    throw new Error("Invalid module registration");
  }

  if (modules.some(item => item.name === feature.name)) {
    throw new Error(`Module already registered: ${feature.name}`);
  }

  modules.push(feature);
}

export function getModules() {
  return [...modules];
}
