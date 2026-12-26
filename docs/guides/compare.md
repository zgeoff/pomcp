# Compare a ring

Save your original character in Path of Building for PoE2. The agent works on that saved copy in
memory. You decide whether to use its proposal in PoB.

1. Run `pomcp builds` to find the saved name. If a name occurs twice, use the full name from the
   list, including any folder prefix.
2. Connect a local MCP client. For clients that read an MCP server map, use this entry.

   ```json
   { "mcpServers": { "pomcp": { "command": "pomcp", "args": ["mcp"] } } }
   ```

3. Send the following Lua as the `code` field of `pomcp_execute`. Replace `Ranger` with your saved
   name. The two numbers show Life before and after a hypothetical swap.

   ```lua
   pob.open("Ranger")
   ring = new("Item"):Item("Rarity: Normal\nGold Ring\nImplicits: 0\n+60 to maximum Life")
   local calc, base = build.calcsTab:GetMiscCalculator()
   local preview = calc({ repSlotName = "Ring 1", repItem = ring })
   return base.Life, preview.Life
   ```

4. To keep the comparison, equip the ring in memory in the same session. The call returns the path
   to a new XML file. If you saved the original again, call `pob.reload()` and repeat the experiment
   first.

   ```lua
   build.itemsTab:AddItem(ring, true)
   build.itemsTab.slots["Ring 1"]:SetSelItemId(ring.id)
   return pob.propose("Gold", "Replace Ring 1 with a Gold Ring for Life")
   ```

5. In the original build, open **Compare > Import > Import from Folder**. Select
   `pomcp/Ranger/Gold.xml` to compare. Delete the variant in your file manager when you no longer
   need it.

For a single CLI run, save both snippets in one Lua file and change the first `return` to
`print(base.Life, preview.Life)`. Run `pomcp run experiment.lua --human`.
