# Blinded synthetic case visual spot check (redacted)

The first two manifest cases were selected in advance of visual review, both after engine/checkpoint/configuration freeze. Inspected actual UV-textured exported GLB triangles from +Z, not a newly generated 2D picture. The authored reference was examined locally. Outline scores are after one uniform bbox registration, with unmatched poses and no identity claim. This review does not establish garment correctness on all ten cases.

| Source SHA-256 prefix | 2D outline IoU | Broad garment geometry/color | Visible accessory | Local defects | Rig |
| --- | ---: | --- | --- | --- | --- |
| 35bc54aff252 | .82460 | Coarse upper/lower appearance retained; closures and contour simplified | Carried object remained as an indistinct protrusion; precise shape and wrist contact not convincing | Face/hand details smear | Static only; N/A |
| dedf9a344975 | .89456 | Coarse silhouette/color retained; graphic detail and cuff borders distorted | Eyewear did not survive as recognizable separate geometry; a dark facial band remains | Eyes and forehead lose detail; local edges uneven | Static only; N/A |

Do not infer garment/accessory fidelity from a successful inference or high silhouette IoU. The 10 case images, ground-truth masks/labels, and generated assets remain protected; this redacted review contains no input image, original filename or output model.
