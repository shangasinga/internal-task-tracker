import { useEffect, useState } from "react";
import { getPhasesMap } from "./getPhasesMap";

export function usePhasesMap() {
  const [phasesMap, setPhasesMap] = useState([]);

  useEffect(() => {
    async function fetchData() {
      const map = await getPhasesMap();
      setPhasesMap(map);
    }
    fetchData();
  }, []);

  return phasesMap;
}