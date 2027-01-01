# The Coordinate Sheet
*The hand-kept ground of the World Hex Map. Written by the keeper of the Core; never written by a harvest.*

Every place either kingdom has fixed, in one ledger: its local atlas square `L(x,y)`, its world square
`W(X,Y)`, its hex `Grid(col,row)` and its axial `H(q,r)`. `tools/build_world_map.py` reads this sheet,
checks every coordinate against the projection below, and draws `assets/axeon-world-hex-map.svg`,
`assets/axeon-world-hex-map.png` and `data/world_map.json` from it.

**This sheet is the sole source of the map.** No machine finds a place, moves a place, or adds one: the
harvest reads the two worlds' scrolls and stops at the shore. When a kingdom fixes a new place, or a
coordinate is found to be wrong, the keeper writes it here by hand and runs the map tool by hand.

The map is drawn by hand, from this sheet — a handcrafted tool, not part of the six-hour harvest:

```bash
python3 tools/build_world_map.py
```

- `L(x,y)` — the kingdom's own atlas square, `0..100` in each direction.
- `W(X,Y)` — the world square: Alderich is `W(Lx+30, Ly+10)`, Erathor is `W(Lx+220, Ly+10)`.
- `Grid(col,row)` — the hex on the `90x35` pointy-top odd-r grid that wraps in `col`.
- `H(q,r)` — the same hex in axial coordinates, for unbounded expansion east without shifting a settled place.

---

## The Projection

<hex_projection>
[POINTY_TOP_ODD_R | WORLD_GRID:90x35_WRAP_X | STEP:4.0 | ROW_HEIGHT:3.4641 | AXIAL_ORIGIN:H(0,0)_AT_W(0,0)_UNBOUNDED_FOR_EXPANSION]
</hex_projection>

## The Projection Rule

<projection_rule>
[LOCAL_TO_WORLD:W_ALDERICH=(Lx+30,Ly+10)_W_ERATHOR=(Lx+220,Ly+10) | WORLD_TO_HEX:row=round(Wy/3.4641)_col=round((Wx-(row%2)*2.0)/4.0)%90 | AXIAL_Q=col-floor((row-(row%2))/2)_R=row | EXPANSION_RULE:NEW_HEXES_ADD_IN_UNBOUNDED_AXIAL(q,r)_OR_SUBTERRANEAN_LAYER(z<0)_WITHOUT_SHIFTING_EXISTING_COORDS]
</projection_rule>

## Erathor — twelve fixed places

<erathor_coordinates>
                  [Aurenhold:              L(50,42) | W(270,52) | Grid(67,15) | Axial(60,15) | Crownlands_capital · First_Flame · 0_days]
                  [Gullhaven:              L(17,50) | W(237,60) | Grid(59,17) | Axial(51,17) | Tidewater_port · Grey_Gull_berth · 4_days_W]
                  [Stonebridge:            L(72,37) | W(292,47) | Grid(73,14) | Axial(66,14) | Ironvein_foothills · Mint_and_Bridge · 1_day_NE]
                  [Highspire:              L(55,14) | W(275,24) | Grid(68,07) | Axial(65,07) | Storm_Peaks · Hollow_Tower · 61_lamp_base · 6_days_N]
                  [Dragonspire_Barrow:     L(58,07) | W(278,17) | Grid(69,05) | Axial(67,05) | Storm_Peaks_crest · 62nd_lamp_at_62nd_step · stair_down_west · ☠4]
                  [Ruins_of_Kharum:        L(64,22) | W(284,32) | Grid(70,09) | Axial(66,09) | Ironvein_pass · Vael_palace · patrol_golem · ☠3]
                  [Barrow_Lantern_Knights: L(40,46) | W(260,56) | Grid(65,16) | Axial(57,16) | Crownlands · Lantern_Road_tomb · sealed_yearly · ☠2]
                  [Thornrest:              L(31,64) | W(251,74) | Grid(62,21) | Axial(52,21) | Thornwood · Sylvari_Wardens · shifting_paths · 3_days_SW]
                  [Duskmere:               L(38,83) | W(258,93) | Grid(64,27) | Axial(51,27) | Marsh · fen_lamp_oil · Fenling_wardens · 5_days_S]
                  [Sunken_Temple_of_Vael:  L(35,89) | W(255,99) | Grid(63,29) | Axial(49,29) | Duskmere_depths · drowned_Spire · tide_magic · ☠3]
                  [Emberwatch:             L(79,77) | W(299,87) | Grid(74,25) | Axial(62,25) | Ashen_Marches · double_wall · Legion_900 · 8_days_SE]
                  [Emberdeep_Mines:        L(84,83) | W(304,93) | Grid(76,27) | Axial(63,27) | Ashen_Marches_below · Below_leaks · ash_steel · ☠5]
                
</erathor_coordinates>

## Alderich — sixteen fixed places

<alderich_coordinates>
                  [Alderhelm:              L(47,46) | W(077,56) | Grid(19,16) | Axial(11,16) | Crownlands_capital · Hall_of_the_Sun · Spire_Third_Drawer]
                  [Stormhaven:             L(26,57) | W(056,67) | Grid(14,19) | Axial(05,19) | Stormreach_port · Sea_Lords_Tower · western_sea_gate]
                  [The_Hollow_Quay:        L(22,63) | W(052,73) | Grid(12,21) | Axial(02,21) | Stormreach_berth · Nightscale_counting_house · Far_Lantern]
                  [Saltmere:               L(30,75) | W(060,85) | Grid(14,25) | Axial(02,25) | Stormreach_south · salt_pans · Nightscale_grey_market]
                  [Ravensbridge:           L(44,60) | W(074,70) | Grid(18,20) | Axial(08,20) | Crownlands · Silverflow_Bridge · Sunken_Bell_Depths]
                  [Hearthcross:            L(45,53) | W(075,63) | Grid(19,18) | Axial(10,18) | Kings_Road_hearth-town · Compact_Stone · Hearth_Roll_House · 16th_settlement]
                  [Silverford:             L(50,69) | W(080,79) | Grid(20,23) | Axial(09,23) | Silverflow_crossing · toll_bridge]
                  [Mirrormere:             L(61,40) | W(091,50) | Grid(23,14) | Axial(16,14) | Central_lake · Still_Lake · shows_fates_not_faces]
                  [The_Lamp_Shore:         L(60,35) | W(090,45) | Grid(22,13) | Axial(16,13) | Lake_Mirrormere · Veil_lamps · Maren_weekly_lamp_tally]
                  [Highcrag:               L(65,18) | W(095,28) | Grid(24,08) | Axial(20,08) | Ashen_Peaks · Dwarf_Gate · Embervein_Deep_Seal(sealed)]
                  [Ironhold:               L(71,24) | W(101,34) | Grid(25,10) | Axial(20,10) | Ashen_Marches · Anvil_Gate · Iron_Brothers_vs_bone_crown]
                  [Thornwatch:             L(80,44) | W(110,54) | Grid(28,16) | Axial(20,16) | Thornwood_east · Wardens_Holt · bark_cut_debts]
                  [Thornhollow:            L(72,57) | W(102,67) | Grid(25,19) | Axial(16,19) | Thornwood_edge · Edge_Path · Snapped_Bow]
                  [Eastern_Ford:           L(84,54) | W(114,64) | Grid(28,18) | Axial(19,18) | Thornwood_treeline · Serricks_Stone · Eastern_Gap]
                  [Barrowgate:             L(50,79) | W(080,89) | Grid(20,26) | Axial(07,26) | Mournlands_border · Last_Gate · ranked_ash_fires]
                  [Velmora:                L(42,86) | W(072,96) | Grid(18,28) | Axial(04,28) | Mournlands · Mournstone_Vault · grey_crown_fire · Iron_Crown]
                
</alderich_coordinates>

## The Western Sea — three marks on the water

<ocean_and_crossing_coordinates>
                  [West_Breakwater:        W(228,52) | Grid(56,15) | Axial(49,15) | Off_Gullhaven · self_lighting_breakwater_lamps]
                  [Sea_Lords_Towers:       W(044,54) | Grid(11,16) | Axial(03,16) | Off_Stormhaven · outer_sea_beacons_of_Second_Age]
                  [Grey_Weed_Meridian:     W(000,60) | Grid(00,17) | Axial(-8,17) | Wrapped_seam_360<->0 · hair_fine_grey_weed · west_compass_inversion]
                
</ocean_and_crossing_coordinates>

## Ground and going

<terrain_and_movement_tokens>
[CROWNLANDS_ROAD:1_HEX_PER_DAY | THORNWOOD:SHIFTING_PATHS_2_DAYS_PER_HEX | ASHEN_PEAKS_AND_STORM_PEAKS:2_TO_3_DAYS_PER_HEX | DUSKMERE_MARSH:BOAT_CHANNELS_ONLY | MOURNLANDS:BARRED_SOUTH_OF_BARROWGATE | WESTERN_SEA:SAIL_CROSSING_WITH_GREY_WEED_DRIFT]
</terrain_and_movement_tokens>

## The roads drawn between them

<mapped_arteries>
[ERATHOR:LANTERN_ROAD(GULLHAVEN-AURENHOLD-STONEBRIDGE)_CONVOY_ROAD(STONEBRIDGE-EMBERWATCH)_MOUNTAIN_ROAD(HIGHSPIRE-DRAGONSPIRE_61_LAMPS) | ALDERICH:KINGS_ROAD(STORMHAVEN-ALDERHELM-HEARTHCROSS-RAVENSBRIDGE-BARROWGATE)_SILVERFLOW_RIVER(MIRRORMERE-SILVERFORD-RAVENSBRIDGE-SEA) | OCEANIC:GULLHAVEN_WEST_TO_STORMHAVEN_GREY_GULL_TRACK]
</mapped_arteries>

## What the two shores share

<symmetry_and_anomalies>
                  [Mirror_Axis:    Both_realms_face_Western_Sea_on_their_west_and_reach_each_other_by_sailing_west_across_Grey_Weed_Meridian]
                  [Parallel_Pairs: Thornwood<->Thornwood | Ashen_Marches<->Ashen_Marches | Vael<->Velmora | Elira<->Elira | Year_412<->Year_412]
                  [South_Lean:     Far_Lantern_at_Hollow_Quay_leans_south_at_dusk | Mournlands_and_Emberdeep_lie_south]
                  [West_Vector:    Velmora_dead_turned_west_at_Grey_Gull_landfall | Dragonspire_Barrow_stair_descends_down_and_west]
                
</symmetry_and_anomalies>

---

*Where a place is added: write its line above in the same form, run `tools/build_world_map.py`, and read
the map to be sure no hex was taken twice. The sheet is the ground; the map is only its shadow.*
