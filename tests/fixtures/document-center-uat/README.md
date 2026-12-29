# Fictional Document Center UAT files

**FICTIONAL / SANDBOX ONLY.** These files were generated for local testing. They are not real contracts, disclosures, photos, or client records. Never upload a real client or company document.

Folder:

`C:\Users\Admin\Desktop\AI Project\tests\fixtures\document-center-uat`

Beginner walkthrough: `docs/FICTIONAL_UAT_FILES.md`

Regenerate the binary files if needed:

```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
Set-Location "C:\Users\Admin\Desktop\AI Project"
node "tests\fixtures\document-center-uat\generate-fictional-uat-files.mjs"
```

The app stores uploaded bytes and never executes them. Do not open the `.exe` fixture as a program. It is a text file renamed for rejection testing.

## Files

| File | Use |
| --- | --- |
| `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf` | Main fictional purchase contract with extractable text. First PDF upload, preview, download, VA submit, and later Contract Intelligence extraction. |
| `duplicate-filename/FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf` | Same filename as the main contract. Duplicate-filename upload. Both records must remain. |
| `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf` | Revised contract. Closing date changed to 12 March 2027. Upload new version after the Client requests a revision. |
| `FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx` | Fictional DOCX disclosure. DOCX upload and download path. Preview is not expected to execute the document. |
| `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.png` | Locally generated fictional house drawing. Image upload and preview. |
| `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.jpg` | Same fictional drawing as JPEG. Alternate image upload. |
| `FICTIONAL_SANDBOX_ONLY_Scanned_Contract_OCR_Required.pdf` | Image-only PDF with no extractable text operators. Reserved for later OCR / Contract Intelligence tests. |
| `FICTIONAL_SANDBOX_ONLY_Contract_Conflicting_Dates.pdf` | Contract whose closing date is earlier than the contract date. Reserved for later Contract Intelligence tests. |
| `FICTIONAL_SANDBOX_ONLY_Contract_Missing_Information.pdf` | Contract with missing buyer, price, earnest money, and signature dates. Reserved for later Contract Intelligence tests. |
| `unsupported-notes.txt` | Unsupported `.txt` deal-document upload. Must be rejected. |
| `unsupported-fake-program.exe` | Harmless text file renamed `.exe`. Must be rejected. Not a real executable. |
| `empty-upload-placeholder.pdf` | Zero-byte PDF. Optional empty-file rejection check. The official empty-upload UAT step is to leave the file picker empty. |

## Exact upload instructions

1. Sign in. Open Real Estate OS, then Document Center.
2. Stay in the **PurchRock** workspace unless a step says Northline.
3. Click **Upload document**.
4. Choose a PurchRock deal, for example `PR-2026-005`.
5. Choose a category, for example **Purchase Contracts** for the contract PDFs, **Photos & Marketing** for the house image, or the matching disclosure category for the DOCX.
6. Click the file field and select the fixture from this folder.
7. Click **Upload**.

### Remaining Document Center checks

| Check | Account | File / action |
| --- | --- | --- |
| Empty upload | VA Test Account `sim-va-pr` | Click **Upload document**. Leave the file empty. Upload stays disabled and the missing-file message appears beside the field. |
| Fictional PDF upload | VA Test Account `sim-va-pr` | Upload `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`. Confirm a new document ID. Confirm seeded `D-1` is unchanged. |
| Duplicate filename | VA Test Account `sim-va-pr` | Upload `duplicate-filename/FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`. Confirm both documents remain. |
| Preview / download | VA Test Account `sim-va-pr` | Open the uploaded PDF. Preview it. Download it. |
| Image preview | VA Test Account `sim-va-pr` | Upload `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.png` or `.jpg`. Preview and download. |
| DOCX path | VA Test Account `sim-va-pr` | Upload `FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx`. Confirm a download path. The drawer should not execute the DOCX. |
| VA submit | VA Test Account `sim-va-pr` | Add a comment and click **Submit for review**. |
| Client revision | Client Test Account `sim-client-pr` | Open the waiting document. Type a revision comment of at least 8 characters. Click **Request revision**. |
| New version after revision | VA Test Account `sim-va-pr` | Open the same document. Click **Upload new version**. Choose `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf`. Resubmit. |
| VA cannot approve | VA Test Account `sim-va-pr` | After submit, confirm the VA cannot approve. |
| Approve and keep history | Client Test Account `sim-client-pr` | Approve after the new version. Confirm earlier revision comments remain. |
| Northline isolation | CSM Test Account `sim-csm` | Switch to Northline. Confirm the PurchRock upload cannot be previewed or downloaded. Northline documents must not appear while PurchRock is selected. |
| Refresh | Same signed-in account that uploaded | Refresh the browser. Confirm the fictional upload is still listed. |
| Unsupported `.txt` | VA Test Account `sim-va-pr` | Try `unsupported-notes.txt`. Confirm rejection. |
| Unsupported `.exe` | VA Test Account `sim-va-pr` | Try `unsupported-fake-program.exe`. Confirm rejection. |

Passwords are not listed here. Use the existing designated test-account passwords from the owner. Do not paste them into docs or chat.

## Reserved for Contract Intelligence

Do not consume these during Document Center upload UAT unless a later analysis test asks for them:

- `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek.pdf`
- `FICTIONAL_SANDBOX_ONLY_Purchase_Contract_Willow_Creek_REVISED_v2.pdf`
- `FICTIONAL_SANDBOX_ONLY_Seller_Disclosure.docx`
- `FICTIONAL_SANDBOX_ONLY_Scanned_Contract_OCR_Required.pdf`
- `FICTIONAL_SANDBOX_ONLY_Contract_Conflicting_Dates.pdf`
- `FICTIONAL_SANDBOX_ONLY_Contract_Missing_Information.pdf`
- `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.png`
- `FICTIONAL_SANDBOX_ONLY_Property_Photo_Willow_Creek.jpg`
