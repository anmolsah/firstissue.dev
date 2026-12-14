/**
 * On-demand loaders for the Explore → GSoC tab.
 *
 * Both the tab's code and its org dataset (src/data/gsoc-orgs.json) live in
 * their own chunks. Each loader is memoized, so ExplorePage can warm them up
 * early (idle time, tab hover) and the tab reuses the same promise when it
 * mounts instead of starting a second download.
 */

let dataPromise = null;
let tabPromise = null;
let loadedData;

/** The dataset if it has already finished downloading, else undefined. */
export const getLoadedGsocData = () => loadedData;

export const loadGsocData = () => {
  if (!dataPromise) {
    dataPromise = import("../../data/gsoc-orgs.json")
      .then((m) => {
        loadedData = m.default || m;
        return loadedData;
      })
      .catch((err) => {
        dataPromise = null; // allow a retry after a failed download
        throw err;
      });
  }
  return dataPromise;
};

/** Loads the tab component and its data in parallel; resolves to the component module. */
export const loadGsocTab = () => {
  loadGsocData().catch(() => {}); // start the data download alongside the code
  if (!tabPromise) {
    tabPromise = import("./GsocTab").catch((err) => {
      tabPromise = null;
      throw err;
    });
  }
  return tabPromise;
};

export const preloadGsoc = () => {
  loadGsocTab().catch(() => {});
};
