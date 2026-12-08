/** Device capability probe (prompt 03 §2). No three: a throwaway canvas asks for webgl2 and is released. */
export interface DeviceCapabilities {
  webgl2: boolean;
  deviceMemoryGb?: number;
  saveData: boolean;
  slowNetwork: boolean;
}

interface NavigatorExtras {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

export function detectCapabilities(doc: Document = document, nav: Navigator = navigator): DeviceCapabilities {
  let webgl2: boolean;
  try {
    const canvas = doc.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    webgl2 = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl2 = false;
  }
  const extras = nav as Navigator & NavigatorExtras;
  const effectiveType = extras.connection?.effectiveType;
  return {
    webgl2,
    ...(typeof extras.deviceMemory === 'number' ? { deviceMemoryGb: extras.deviceMemory } : {}),
    saveData: extras.connection?.saveData === true,
    slowNetwork: effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g',
  };
}
