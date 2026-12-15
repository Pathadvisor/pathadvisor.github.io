# Data freshness check

Checked: **2026-12-14** (overnight run). Report only: no file in `data/` was changed.

**Bottom line:**
- Every file in `data/` was retrieved on 2026-12-13.
- All 29 source links work (HTTP 200, no redirects to other pages).
- Every source I could read still shows the same year as our data (2026–27 or Fall 2026).
- Nothing is outdated today.
- Four things will need a check soon. They are listed under "Watch list" below.

## How I checked
- Every `https://` link in `data/*.json` was opened (29 links). All returned 200 at the same address.
- For each yearly source, I read the live page and compared the year and a few key numbers with our data.
- I tried the likely address of next year's version (for example `COA_2027.2028`, `Acc_Flowchart_2026_web.pdf`). A "404" means next year's file isn't posted there yet.
- Some pages build their content with JavaScript (BYU–Hawaii's cost-of-attendance page, BYU's recruiting calendar, the Marriott flowchart index pages). A link check can't read those, so they're marked "open in a browser".

## File by file

| File | Retrieved | Status | What I found | Source |
| --- | --- | --- | --- | --- |
| `byuh-requirements.json` | 2026-12-13 | **Current** | The catalog home page says "Welcome to the 2026 - 2027 Catalog". The Accounting B.S. page says "Effective Sep. 2026, Last Revision 6/11/2026". The Business Management page is from the same catalog year. | https://catalog.byuh.edu/ · https://catalog.byuh.edu/accounting-bs · https://catalog.byuh.edu/business-management-bs · https://catalog.byuh.edu/curriculum-requirements · https://catalog.byuh.edu/religious-education |
| `byu-transfer-equivalencies.json` | 2026-12-13 | **Current (links work)** | The search and request pages load. The equivalency results themselves sit behind a search form, so they weren't re-run. | https://commtech.byu.edu/noauth/transferEquivalency/ · https://commtech.byu.edu/noauth/transferEquivalency/request/request.php · https://enrollment.byu.edu/registrar/transfer-course-planning |
| `byu-marriott-prerequisites.json` | 2026-12-13 | **Current, will change soon** | The prerequisites page still says "in effect for the Fall 2026 application". The application page shows Fall 2025 and Fall 2026 admission statistics, matching our `admitted2026` figures. Prerequisites for the **Fall 2027** application (due June 2027) aren't posted yet. | https://marriott.byu.edu/advisement/applying/prerequisites/ · https://marriott.byu.edu/advisement/applying/application-information/ |
| `career-timeline.json` | 2026-12-13 | **Current** | The Marriott application page still gives the deadline as the last business day of June at 4:30 p.m. MDT, as our data does. The BYU–Hawaii internship and career pages load. The accounting and finance flowcharts are still the **2025** PDFs. No 2026 PDF is at the matching address (404), and the flowchart index pages load their links with JavaScript. | https://marriott.byu.edu/wp-content/uploads/Acc_Flowchart_2025_web.pdf · https://marriott.byu.edu/wp-content/uploads/Fin_Flowchart_2025_web.pdf · https://marriott.byu.edu/acc/bsacc/what-will-i-study/flowcharts/ · https://marriott.byu.edu/bsfin/academics/what-will-i-study/flowcharts/ · https://marriott.byu.edu/acc/admissions/bs-acc/admission-criteria/ · https://career.byuh.edu/internships |
| `semester-costs.json` | 2026-12-13 | **Current** | BYU tuition: undergraduate Fall 2026 & Winter 2027, $3,548 member / $7,096 non-member at 12+ credits, and $376 per credit. This matches our data. BYU's cost of attendance is the 2026-27 chart. BYU Marriott's fact sheet shows a Class of 2026 undergraduate average starting salary of $75,170, which matches. No 2027-28 BYU–Hawaii cost page exists yet (`COA_2027.2028` → 404). | https://enrollment.byu.edu/tuition · https://enrollment.byu.edu/cost-of-attendance · https://financialaid.byuh.edu/COA_2026.2027 (open in a browser to re-check figures) · https://marriott.byu.edu/news/fact |
| `recruiting-radar.json` | 2026-12-13 | **Current, will change soon** | Our data uses BYU's **2026** recruiting calendar, and the file already says the 2027 calendar wasn't published. The 2026 link still works. I couldn't find a 2027 calendar link on careerlaunch.byu.edu (the page builds its links with JavaScript). The BYU–Hawaii fair page still says the fair is "held each fall semester", as our data says. | https://careerlaunch.byu.edu/0000019c-24bc-d01f-a9dd-b5fcbe0b0001/recruiting-calendar-2026 · https://career.byuh.edu/career-and-graduate-fair · https://marriott.byu.edu/bsfin/careers/internships |
| `resume-guide.json` | 2026-12-13 | **Current** | The Marriott résumé template `Marriott-Resume-TemplatePreBus-26.docx` still downloads. No `-27` version exists yet (404). The BYU–Hawaii résumé page loads. | https://marriott.byu.edu/advisement/wp-content/uploads/sites/12/Marriott-Resume-TemplatePreBus-26.docx · https://career.byuh.edu/resumes |
| `job-skills.json` | 2026-12-13 (updated) | **Nothing to check** | This is the app's own skill list, not an official source, so it has no source links. Its class links depend on `byuh-requirements.json`, which is current. | none |

Also checked: https://www.byu.edu/gradstudiesinfo/graduate-studies-policy-handbook (the source for BYU's year-term codes) works.

**Added 2026-12-14** (Preston's OK): BYU's minimums for an undergraduate degree, 120 credit hours with at least 30 earned at BYU in Provo, in `byu-marriott-prerequisites.json`. Source: https://policy.byu.edu/view/undergraduate-education-and-graduation-policy (approved 17 Nov 2025). Check it again each summer.

**Added 2026-12-15** (Preston's OK): BYU–Hawaii's credit limits, 18 in Fall and Winter and 12 in Spring without the major program dean's approval, in `byuh-requirements.json`. Sources: https://policies.byuh.edu/enrollment-policy (section 1.2.9, last modified 09/26/2026) and https://registrar.byuh.edu/credit-overload. Check them again with each new catalog.

## Watch list (what to re-check, and when)
1. **January 2027: BYU 2027 recruiting calendar.** Update `recruiting-radar.json` when BYU posts it. Today the app correctly describes 2026 as past dates.
2. **Spring 2027: BYU Marriott prerequisites for the Fall 2027 application.** The page still says Fall 2026. Re-check before students apply in March–June 2027 (`byu-marriott-prerequisites.json`, `career-timeline.json`).
3. **Accounting and finance flowcharts.** The app links the 2025 PDFs. Open the two flowchart index pages above in a browser to see whether a newer version is posted.
4. **Summer 2027: 2027–28 costs.** BYU–Hawaii `COA_2027.2028`, BYU tuition and cost of attendance, and the BYU Marriott fact sheet salary for the Class of 2027 (`semester-costs.json`).
5. **Fall 2027: the 2027–28 BYU–Hawaii catalog** (`byuh-requirements.json`).

## Couldn't check automatically
- **BYU–Hawaii cost of attendance numbers:** the page content is loaded by JavaScript. The link works and the address still says 2026.2027.
- **BYU Transfer Equivalency results:** behind a search form; not re-run.
- **BYU recruiting calendar contents and the Marriott flowchart index pages:** loaded by JavaScript.
