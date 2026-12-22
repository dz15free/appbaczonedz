/** JSON-LD داخل وسم `<script>`: نصّ فيه `</script>` كان سيُغلق الوسم
 *  ويصير ما بعده جزءاً من الصفحة. `\u003c` هو `<` نفسه عند قارئ JSON. */
export function ldJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
