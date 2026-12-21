import fs from "node:fs"
const workflow = JSON.parse(fs.readFileSync("docs/n8n/AI_Email_Sorter_V3_1_5_Dashboard_Mode_Fixed.json", "utf8"))
for (const name of ["Build HTML Dashboard", "Validate Dashboard Row", "Fetch Whole Inbox For Dashboard"]) {
  const node = workflow.nodes.find((item) => item.name === name)
  const text = node.parameters.jsCode || JSON.stringify(node.parameters, null, 2)
  fs.writeFileSync(`scripts/_peek-${name.slice(0, 12).replace(/\s/g, "_")}.txt`, text.slice(0, 2200))
  console.log(name, text.length)
}
