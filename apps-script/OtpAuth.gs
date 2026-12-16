/**
 * Standalone Google Apps Script for Bonhoeffer Mobile App OTP Login
 * Supports "Mob_App_Users" (Column B = Email) and "Resitered_Users" (Column A = Email).
 *
 * SETUP:
 * 1. Open Spreadsheet > Extensions > Apps Script.
 * 2. Paste this code into Code.gs (or update handleSendOtp in your existing script).
 * 3. Select "authorizePermissions" from the toolbar and click Run -> Allow email access.
 * 4. Click Deploy > New deployment > Type: Web app > Execute as: Me > Who has access: Anyone.
 * 5. Copy the generated Web App URL (/exec) and set it as APPS_SCRIPT_URL in the app environment.
 */

var MOB_APP_USERS_SHEET_NAME = "Mob_App_Users";
var REGISTERED_SHEET_NAME = "Resitered_Users";
var OTP_LOG_SHEET_NAME = "OTP_Logs";
var DEVELOPER_EMAIL = "mis@bonhoeffermachines.in";

function authorizePermissions() {
  var userEmail = Session.getActiveUser().getEmail() || DEVELOPER_EMAIL;
  MailApp.sendEmail(userEmail, "Bonhoeffer OTP Script Authorized", "Email OTP sending permission is active.");
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var action = String(params.action || '').trim().toLowerCase();

  if (action === 'sendotp') return handleSendOtp(params);
  if (action === 'verifyotp') return handleVerifyOtp(params);

  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: "Unsupported action. Use sendOtp or verifyOtp."
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var params = {};
  if (e && e.postData && e.postData.contents) {
    try { params = JSON.parse(e.postData.contents); } catch (err) { params = e.parameter || {}; }
  } else if (e && e.parameter) {
    params = e.parameter;
  }

  var action = String(params.action || '').trim().toLowerCase();
  if (action === 'sendotp') return handleSendOtp(params);
  if (action === 'verifyotp') return handleVerifyOtp(params);

  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: "Unsupported action."
  })).setMimeType(ContentService.MimeType.JSON);
}

function getAllowedEmails_(ss) {
  var allowed = {};
  allowed[DEVELOPER_EMAIL.toLowerCase()] = true;

  var mobSheet = ss.getSheetByName(MOB_APP_USERS_SHEET_NAME);
  if (mobSheet && mobSheet.getLastRow() >= 2) {
    var mobEmails = mobSheet.getRange(2, 2, mobSheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < mobEmails.length; i++) {
      var em = String(mobEmails[i][0] || '').trim().toLowerCase();
      if (em) allowed[em] = true;
    }
  }

  var regSheet = ss.getSheetByName(REGISTERED_SHEET_NAME) || ss.getSheetByName("Registered_Users");
  if (regSheet && regSheet.getLastRow() >= 1) {
    var regEmails = regSheet.getRange(1, 1, regSheet.getLastRow(), 1).getValues();
    for (var j = 0; j < regEmails.length; j++) {
      var rem = String(regEmails[j][0] || '').trim().toLowerCase();
      if (rem) allowed[rem] = true;
    }
  }

  return allowed;
}

function handleSendOtp(params) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: "No active spreadsheet found." }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var cleanEmail = String(params.email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: "Email address is required." }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var allowed = getAllowedEmails_(ss);
  if (!allowed[cleanEmail]) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: "This email is not registered in Mob_App_Users or Resitered_Users."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var otp = Math.floor(100000 + Math.random() * 900000).toString();
  var timestamp = new Date();

  var logSheet = ss.getSheetByName(OTP_LOG_SHEET_NAME);
  if (!logSheet) {
    logSheet = ss.insertSheet(OTP_LOG_SHEET_NAME);
    logSheet.appendRow(['Email', 'OTP', 'Timestamp', 'Verified']);
  } else if (logSheet.getLastRow() === 0) {
    logSheet.appendRow(['Email', 'OTP', 'Timestamp', 'Verified']);
  }
  logSheet.appendRow([cleanEmail, otp, timestamp, false]);

  var otpSubject = "Bonhoeffer Portal Login OTP";
  var otpBody = [
    '<div style="font-family: Arial, sans-serif; text-align: center; color: #1a2233; max-width: 500px; margin: 0 auto; border: 1px solid #e4e9f2; border-radius: 12px; padding: 24px;">',
    '  <h2 style="color: #182848; margin-bottom: 8px;">Bonhoeffer Dealers Portal</h2>',
    '  <p style="color: #4b5563; font-size: 14px;">Your 6-digit One-Time Password (OTP) is:</p>',
    '  <div style="margin: 20px 0;">',
    '    <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; background-color: #eef3fb; padding: 12px 28px; border-radius: 8px; display: inline-block; color: #182848; border: 1px solid #c9d8f2;">' + otp + '</span>',
    '  </div>',
    '  <p style="font-size: 13px; color: #64748b;">Valid for 5 minutes. Do not share this OTP with anyone.</p>',
    '</div>'
  ].join('\n');

  try {
    MailApp.sendEmail({
      to: cleanEmail,
      subject: otpSubject,
      htmlBody: otpBody,
      noReply: true
    });
  } catch (mailErr) {
    try {
      GmailApp.sendEmail(cleanEmail, otpSubject, "Your OTP is: " + otp, { htmlBody: otpBody });
    } catch (gmailErr) {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        error: "Error sending OTP email: " + mailErr.toString()
      })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    message: "OTP sent successfully to " + cleanEmail
  })).setMimeType(ContentService.MimeType.JSON);
}

function handleVerifyOtp(params) {
  var cleanEmail = String(params.email || '').trim().toLowerCase();
  var cleanOtp = String(params.otp || '').trim();

  if (!cleanEmail || !cleanOtp) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: "Email and OTP are required."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: "No active spreadsheet found."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var logSheet = ss.getSheetByName(OTP_LOG_SHEET_NAME);
  if (!logSheet) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: "No OTP log found. Please request a new OTP."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var data = logSheet.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    var row = data[i];
    var rowEmail = String(row[0] || '').trim().toLowerCase();
    var rowOtp = String(row[1] || '').trim();
    var isVerified = Boolean(row[3]);

    if (rowEmail === cleanEmail && rowOtp === cleanOtp && !isVerified) {
      var otpTime = new Date(row[2]).getTime();
      var now = new Date().getTime();
      if (!isNaN(otpTime) && (now - otpTime) <= 300000) {
        logSheet.getRange(i + 1, 4).setValue(true);
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          verified: true,
          email: cleanEmail,
          message: "Login successful!"
        })).setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          error: "OTP has expired (valid for 5 minutes). Please request a new one."
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: "Invalid or expired OTP. Please check and try again."
  })).setMimeType(ContentService.MimeType.JSON);
}
