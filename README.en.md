# Eksen CAD/CAM

**0.48.1 Beta** · [Türkçe](README.md) · [Contributing](CONTRIBUTING.md)

Eksen is a Turkish-language desktop CAD/CAM application built on FreeCAD. Sketch on a face, add or cut material, inspect assemblies and plan machining operations against a defined stock. The web interface connects to a local Python server bound to `127.0.0.1`.

**Personal and internal business use is free.** You may sell your own designs and manufactured parts. Selling Eksen, redistributing it or offering it as a service requires [prior written permission](#license).

## Screenshots

**Part design** · Bearing plate dimensions, feature tree and plate settings. Click any screenshot to enlarge it.

[![Eksen showing a 144 × 96 × 16 mm bearing plate with four pockets and five holes](docs/screenshots/part.png)](docs/screenshots/part.png)

| Assembly | Technical drawing | CAM |
| :---: | :---: | :---: |
| [![Flange with a circular pattern of eight pins](docs/screenshots/assembly.png)](docs/screenshots/assembly.png) | [![Four dimensioned views of a mounting plate](docs/screenshots/drawing.png)](docs/screenshots/drawing.png) | [![Face milling toolpath over aluminum stock](docs/screenshots/cam.png)](docs/screenshots/cam.png) |

## Quick start

1. Install [FreeCAD](https://www.freecad.org/downloads.php) with Python, Part, Sketcher and CAM. The tested configuration is Windows 11 x64 with FreeCAD 26.3.0.
2. Extract the source and run `Eksen.cmd`. If detection fails, select the FreeCAD executable. To try a stock example, launch `Eksen_Kutuk.cmd`.
3. Open a STEP file with **Ctrl+O**. Shift-drop a file to preview it. Use **Ctrl+S** to save a native `.eksen` project.
4. Close the window and press **Ctrl+C** in the server terminal to end the session.

The optional Windows launcher can be compiled with `build-launcher.cmd`. Keep the resulting executable next to the source files. The Linux launcher, `sh Eksen.sh`, requires a Python interpreter compatible with FreeCAD. Linux was not verified for this build.

## 3D printing

Eksen 0.48.1 includes a local slicer. It uses **NumPy and Shapely 2** in FreeCAD’s Python environment. No separate slicer installation is required. You can still arrange and export an STL if these packages are missing.

**Dilimleme → Hız profili** offers Balanced (default), Efficient, Orca Standard and legacy Eksen speeds. The first three use numeric data extracted from [OrcaSlicer system profiles](https://github.com/OrcaSlicer/OrcaSlicer/tree/main/resources/profiles) in version 2.4.2. **En hızlı yönü bul** compares six orientations. Efficient mode can emit G2/G3 arcs on the Centauri Carbon. Confirm arc support before printing. Eksen handles geometry, supports, temperatures, start and end routines, and motion timing locally. A 0.6 mm nozzle at 0.20 mm borrows speed targets from the closest 0.18 mm preset and keeps the selected layer height. Check filament limits before printing. The [Turkish guide](HIZ_PROFILLERI.md) includes test results and the offline import procedure.

1. On Windows, run `Eksen_Dilimle.cmd` to try a sample flange. Open **Dilimleme** for the active model or use **STL aç** to import an STL. Placement leaves the CAD model unchanged.
2. Select your printer, installed nozzle (0.4 or 0.6 mm) and material (PLA, PETG or ABS). The example defaults to an ELEGOO Centauri Carbon with a 0.6 mm nozzle and PLA. Both profiles assume a textured PEI plate.
3. Set the orientation, scale, copy count and spacing. Shift-click to reposition the group. The striped corner marks a printer exclusion zone.
4. Click **Tablayı dilimle**. In **Önizle**, inspect the first layer, thin walls, bridges and supports with the layer slider. Print time and filament use are estimates.
5. Save G-code or a sliced `.gcode.3mf` file. Eksen sends no jobs to a printer. The 3MF package includes the mesh and G-code. Support for vendor-specific features is not guaranteed.

**The Bambu Lab P1S profile is experimental** and has not been validated on hardware. It requires a clean nozzle and filament already loaded to the nozzle from an external spool. AMS is unsupported.

**Supports start on the build plate only.** Normal mode generates columns. Tree mode creates branches and switches to columns for large regions. Features narrower than the nozzle can disappear. Review warnings and verify the physical setup before printing.

**PLA supports.** In both modes, Eksen automatically builds a 100% solid support roof at least three layers thick wherever height permits. The top roof lines run perpendicular to the infill of the first part layer above them. Eksen limits that layer to 22 mm/s in the overhang region. After selecting a 0.6 mm nozzle, choose **0,20 mm** in **Katman** for a 0.20 mm vertical gap. The default 0.30 mm layer leaves a 0.30 mm gap. Try a small sample first, as a smaller gap can make supports harder to remove.

Each job supports one plate, one material and up to 16 copies of one model. Limits are 64 MiB per input STL, 200,000 triangles including copies, and 120 MiB of G-code.

Use **Yalnız destek** to isolate the support paths in a sliced preview. This control appears only if there are support paths.

## Scope

- Large STEP files are read from disk by an isolated worker starting at 32 MiB. Disk space and available memory still matter.
- Complex assemblies open in a WebGL 2 preview with up to 25,000 occurrences and five million triangles. Select a suitable solid to edit it in a separate tab. Keep the original file for extraction. STEP sources above 128 MiB are excluded from project ZIPs.
- The source distribution uses custom hole sizes and presets. It does not bundle the ISO 273 diameter table.
- Advanced CAM tools use NumPy, Shapely 2 and OpenCAMLib in FreeCAD's Python environment.

**Treat all NC output as a draft.** Verify the controller, work offsets, tools, fixtures and travel limits before machine use. Catalog entries do not certify a machine.

## Support Eksen

If Eksen helps in your workshop, consider a voluntary donation to support development. [Contact the project owner about supporting Eksen](https://github.com/menaccc/Eksen/issues/new?title=Supporting%20Eksen). This is a public page. Keep personal and payment details private.

Donations are optional and grant no additional license rights.

## License

The [Eksen CAD/CAM Use License 1.0](LICENSE) allows personal and internal business use, including private adaptations. The source is available for inspection with restrictions on redistribution.

- You can charge for design and manufacturing work and sell your own drawings, models, CNC programs and finished parts without owing Eksen royalties.
- Share the official repository link so others can obtain Eksen directly.
- Obtain prior written permission to sell or redistribute Eksen, including modified versions and bundles, or to give third parties access to its functionality as a service. These restrictions also apply to free distribution and hosting.

[Request written permission](https://github.com/menaccc/Eksen/issues/new?title=Eksen%20license%20request). A request alone does not grant permission. GitHub's terms govern viewing and forking on the platform.

Fonts and external dependencies retain their own licenses. See [third-party notices](THIRD_PARTY_NOTICES.md).
