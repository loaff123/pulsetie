# Which pulse belongs to which frame?

A repeated trigger train can fit several clock offsets equally well after a dropout. The [pyControl synchronization guide](https://pycontrol.readthedocs.io/en/latest/user-guide/synchronisation/) describes irregular pulses for synchronizing recordings. The [Open Ephys event format](https://github.com/open-ephys/open-ephys-python-tools/blob/main/src/open_ephys/analysis/README.md) illustrates why preprocessing must preserve channel, edge direction and sample timing. These are use cases. The value of previewing competing explanations before picking an alignment remains a product hypothesis.

## Contract and algorithm

For an A time x, the model gives B time x(1+d)+c. The rate deviation d lies within ±ppm/1,000,000 and c within the offset bounds. A pair (x,y) fits when |dx+c−(y−x)| ≤ tol. Because both the transformed A gaps and B gaps exceed twice tol, all hits at a fixed clock form an increasing one-to-one matching. Bounds include equality. No gap penalty or distributional prior enters the score.

1. `data.mjs` discards impossible pairs with a sliding window. For integer y, expanding the offset window by floor(x·ppm/1,000,000) and tol is sufficient. Under the input limits the product is below 2⁵³ and the quotient is small enough to preserve the floor.
2. Each surviving pair defines a closed strip in the (d,c) plane. A maximum set of strips intersects the box in a compact convex polygon, possibly a segment or point. Every point in that intersection has exactly the same hits since an additional hit would improve the maximum. The affine query therefore attains its extremes at vertices and covers every value between them. Distinct sets can still project onto the same interval.
3. `core.mjs` sweeps every strip boundary and both offset edges, clipping to the rate bounds. Every vertex lies on at least one of these lines, including box corners and degenerate cases. Intersecting the other strips with one line gives intervals. Starts precede ends at equal positions so a point optimum survives. A second pass over lines reaching the global peak collects distinct bit masks, extrema and endpoint clocks. Intersecting masks gives shared links. Merging touching or overlapping ranges preserves genuine gaps. At score zero the prior box alone determines the range.
4. For K candidates a shortcut tests scores K and K−1. On each line, one empty interval must be the omission. Otherwise only removing the largest lower bound or smallest upper bound can repair an empty intersection. Keeping the runners-up handles ties. The general sweep runs if this fails. Overall sorting costs O(K² log K) comparisons plus variable-width mask operations and output. Input, candidate and output caps bound work. The fast path targets sparse dropout cases with tight offset bounds.
5. Event fractions have safe integer components under the documented limits. Rounded division preserves order, with equal floating results resolved by BigInt cross products. Projection and reduction use BigInt. Visual values are rounded. Exact fractions are available on screen and in exports.
6. `inspect.mjs` groups optimal patterns by each A pulse's partner or absence and minimizes the largest remaining group. Ties prefer a pulse always matched, then the earliest index. This assumes an external check is available. It gives no probability to an answer. The CLI and browser worker share the engine.

## Checks and failure criteria

| Gate | Evidence |
| --- | --- |
| Exact agreement in at least 300 small cases, all witnesses attainable | [Python reference](reference.py) enumerated intersections of all boundary pairs using Fraction and the full Cartesian product. [525 passed](evidence/reference.json), 13 fixed and 512 seeded with 1931. Includes 278 tied cases, 227 with separate bands, one with no hits and 3,758 endpoint checks. |
| No silent omission, invalid input or stale output | 15 Node test groups include 600 shortcut comparisons against the unrestricted sweep, dense gaps, resets, duplicates, boundary contacts, long logs and oversized output. Verification rejects [a damaged report](evidence/rejected.json) missing an equally good pattern. |
| At least 150 trials, under 2 s per method per ordinary case, stress at least 1,000 candidates under 10 s | [Per-case records, selected inputs and timings](evidence/benchmark.json). Run on Linux AMD EPYC 9V74, one allowed CPU for the benchmark, Node 24.22.3, 256 MiB old-space cap. |
| Both languages, keyboard, subpath, downloads and recovery | [Chromium checks](evidence/browser.txt) at four widths, including touch emulation. Tests cover control labels, SVG description, overflow, console, resource bytes, refresh, invalid input and export contents. No physical phones or assistive technology trials. |

Review exposed a case with 65 × 65 tied patterns. The interface now preserves the rejected input for download and hides the previous result. A shift of −42 µs over a day also exposed a display problem. Its rate rounds to zero at three decimal places in ppm, so endpoint details now include the fraction −7/14400. CSV headers name the endpoints explicitly.

## Field of validity

Suppose the true offset is zero. A records [0,10000,20000] and B records [10000,20000,30000] µs because each missed an opposite end. With zero drift and tolerance and offsets [0,10000], the unique maximum has three links at +10000 µs. All three are wrong. The actual alignment has only two. This [regression case](test.mjs) is a reason to prefer irregular markers, record independent anchors and check bounds. Shared means invariant under maximization. It does not certify hardware identity.

Nonlinear drift, clock jumps, dense edges, unknown time units and asymmetric propagation delays need separate treatment. Even a single pattern can leave a range of rates. Projected intervals describe the clock model, with no new observation error or statistical coverage claim.

## Comparing choices

Seed 193103 produces 120 irregular and 60 periodic synthetic trains of 20–32 pulses. The latter lose two pulses at each end of B. Remaining opportunities have 19% drop probability and retained hits have 16% probability of an extra edge. True drift is within ±100 ppm, timing perturbation within ±50 µs plus rounding. All methods use the same logs, ±150 ppm bound, [−370000,500000] µs offset window and 52 µs tolerance. Simpler methods use unit rate. Only scoring sees the identities.

| Method | Correct / returned | Median ms |
| --- | ---: | ---: |
| Index with first-hit offset | 290 / 487 | 0.014 |
| Nearest within tolerance at offset midpoint | 13 / 16 | 0.008 |
| One- and two-hit fits, first maximum | 2520 / 3588 | 0.295 |
| Same fits, closest to midpoint at ties | 3588 / 3588 | 0.295 |
| PulseTie, shared pairs only | 2559 / 2559 | 1.712 |

The two-fit rows share a single exhaustive pass over unit-rate fits through one candidate centre and lines through two candidate centres. Times are single-run wall measurements and include both tie policies together. The baseline arithmetic targets these small inputs only. PulseTie evaluates the continuous feasible region and also computes all bands. It achieved a higher score in 41 cases. It returned 70.2% of the 3,644 true pairs and withheld all 1,085 periodic pairs. Its 2,559 irregular pairs compare with 2,520 for either two-fit policy. The midpoint policy benefits from the generator's true offsets of 40–90 ms around a 65 ms midpoint. That strong prior makes the faster baseline preferable here for raw recall. The advantage of exhaustive reporting is knowing when the bounds alone cannot choose a pairing.

A separate [Linux pipe capture](evidence/pipe.json) records 100 sends and receives. The parent times sends with CLOCK_MONOTONIC_RAW and the child times receipt with monotonic_ns, using different origins. The parent waits 35 ms after the handshake. The two processes share hardware. Sleep intervals were seeded with 37019 and elapsed values were measured. Different ordinals were removed on each side after capture. The solver only sees the [unlabelled input](examples/pipe.json). Both two-hit policies and PulseTie recovered all 83 common pairs, in about 23 and 68 ms respectively. Event 50 was hidden on both sides. A = 1,718,416 µs maps to about [1,754,864.076, 1,755,084.998] µs, containing the observed 1,754,869 µs. One holdout cannot establish coverage. Run `python3 -B capture.py > fresh.json` on Linux to sample again. Scheduling and transport latency will differ.

The 1,000-candidate case with one displaced hit took 371 ms versus 2,376 ms with the shortcut disabled and identical output. The 2,000-candidate clean and displaced cases took 1,210 and 1,014 ms. Peak benchmark process RSS was 122,244 KiB. These structured stress cases give no worst-case latency guarantee for the general sweep.

## Distribution

The [release script](release.py) selects explicit files and adds a SHA-256 manifest to the source archive. The site needs only ten files including license and .nojekyll. No dependencies are bundled. Optional browser testing uses Playwright (Apache-2.0), pyee (MIT), greenlet (MIT and PSF terms) and typing_extensions (PSF terms). See the [README](README.md) for commands.
