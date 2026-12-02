# Third-party model weights

ReaganXS uses community and research super-resolution weights.  
**Premium / Desktop run these under their published licenses.**  

## Models we ship

| ID / file (typical) | Author | Architecture | License | Commercial use | Credit |
|---------------------|--------|--------------|---------|----------------|--------|
| `4xRealWebPhoto_v2_rgt_s` | Philip Hofmann (Helaman) | RGT-S | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Allowed | Required |
| `4xBHI_realplksr_dysample_real` | Philip Hofmann (Helaman) | RealPLKSR | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Allowed | Required |
| `4xRealWebPhoto_v4_dat2` (if enabled) | Philip Hofmann (Helaman) | DAT-2 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Allowed | Required |

**Sources:** [OpenModelDB](https://openmodeldb.info/) model pages; author GitHub releases (e.g. Phhofm/models).

## Official pretains (bases used in training)

| Model | Authors | License |
|-------|---------|---------|
| RGT / RGT-S | Zheng Chen et al. | Apache-2.0 |
| ATD (`003_ATD_SRx4_finetune`) | Leheng Zhang et al. | Apache-2.0 |
| DAT / DAT-2 | Zheng Chen et al. | Apache-2.0 |

## Attribution (required for CC BY)

When these weights are distributed or offered in a paid product, credit at least:

> RealWebPhoto / BHI models © Philip Hofmann (Helaman), licensed under CC BY 4.0.  
> Official RGT / ATD / DAT pretains © their respective authors, Apache-2.0.

## Policy

- **Do not** add weights licensed **CC BY-NC**, **CC BY-NC-SA**, or “research / non-commercial only” to paid tiers.
- Before enabling a new model ID, verify **Rights** on OpenModelDB (or the author release) and update this file.
- Upscaled **outputs** are generally not bound by the same terms as the weight file; **shipping and monetizing the weights** is what these licenses regulate.
- Report license issues: open a GitHub issue on the ReaganXS repo.

## Links

- OpenModelDB licenses overview: https://openmodeldb.info/docs/licenses  
- CC BY 4.0: https://creativecommons.org/licenses/by/4.0/  
- Apache-2.0: https://www.apache.org/licenses/LICENSE-2.0  