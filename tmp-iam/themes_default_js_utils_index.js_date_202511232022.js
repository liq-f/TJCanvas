// 工具类文件

/**
 * 全角转半角字符
 */
function toSBC(str) {
  var result = "";
  if(str !=null &&str != undefined && str!=''){
      var len = str.length;
      for (var i = 0; i < len; i++) {
          var cCode = str.charCodeAt(i);
          //全角与半角相差（除空格外）：65248（十进制）
          cCode = (cCode >= 0xFF01 && cCode <= 0xFF5E) ? (cCode - 65248) : cCode;
          //处理空格
          cCode = (cCode == 0x03000) ? 0x0020 : cCode;
          result += String.fromCharCode(cCode);
      }
  }
  return result;
}


//显示提示信息
function showMsg(id, errormsg) {
  $(id).poshytip('update', errormsg);
  $(id).poshytip('show');
}

function validateFieldNoMsg(id, regex, errormsg, trim) {
  var value = trim ? $.trim($(id).val()) : $(id).val();

  if (undefined == value) {
      return true;
  }
  if (!regex.test(value)) {
//		showMsg(id, errormsg);
      return false;
  }
  $(id).poshytip('hide');
  return true;
}

/**
* 动态加载CSS
* @param {string} url 样式地址
*/
function dynamicLoadCss(url) {
  var head = document.getElementsByTagName('head')[0];
  var link = document.createElement('link');
  link.type='text/css';
  link.rel = 'stylesheet';
  link.href = url;
  head.appendChild(link);
}

function changeLanague(language) {
  var herf = window.location.href;
  var temp = (herf.indexOf('?') > 0) ? "&" : "?";
  var lang = (language == 1) ? "zh_CN" : "en";
  $.cookie('global_language', language, {expires: 7, path: '/', domain: '.bamboocloud.com'});
  document.cookie = "language="+language;
  if (herf.indexOf("locale=") > 0) {
      if (herf.indexOf("zh_CN") > 0) {
          herf = herf.replace("locale=zh_CN", "locale=en");
      } else {
          herf = herf.replace("locale=en", "locale=zh_CN");
      }
      window.location.href = herf;
  } else {
      window.location.href = window.location.href + temp + "locale=" + lang;
  }
}

//获取url中的参数
function getUrlParam(name) {
  var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)"); // 构造一个含有目标参数的正则表达式对象
  var r = window.location.search.substr(1).match(reg); // 匹配目标参数
  if (r != null) return unescape(r[2]);
  return null; // 返回参数值
}

function clearErrorMsg(){
  $("#errorDivMsg").parent().hide(); // 点击登录时，清除认证info和error提示信息
  $("#infoDivMsg").parent().hide();
  $("#usernameErrorDivMsg").parent().hide();
  $("#passwordErrorDivMsg").parent().hide();
  $("#otpOrSmsErrorDivMsg").parent().hide();
  $("#checkcodeErrorDivMsg").parent().hide();
  $("#infoDivMsg").parent().hide();
}

/** 显示认证info和error信息 */
function setInfoOrErrorMsg(divMsg, txt) {
  $("#" + divMsg + "DivMsg").html(txt);
  $("#" + divMsg + "DivMsg").parent().show();
}

function setInfoOrErrorMsgMiBao(divMsg, txt) {
  $("#" + divMsg + "MibaoDivMsg").html(txt);
  $("#" + divMsg + "MibaoDivMsg").parent().show();
  $("#infoMibaoDivMsg").parent().hide();
}

function setInfoOrErrorMsgCertification(divMsg, txt){
  $("#" + divMsg + "CertificationDivMsg").html(txt);
  $("#" + divMsg + "CertificationDivMsg").parent().show();
  $("#infoCertificationDivMsg").parent().hide();
}

function setInfoOrErrorMsgRemind(divMsg, txt) {
  $("#" + divMsg + "RemindDivMsg").html(txt);
  $("#" + divMsg + "RemindDivMsg").parent().show();
  $("#infoRemindDivMsg").parent().hide();
}

function setInfoOrErrorMsgBindWechat(divMsg, txt) {
  $("#" + divMsg + "BindWechatDivMsg").html(txt);
  $("#" + divMsg + "BindWechatDivMsg").parent().show();
}

function setInfoOrErrorMsgBindQQ(divMsg, txt) {
    $("#" + divMsg + "BindQQDivMsg").html(txt);
    $("#" + divMsg + "BindQQDivMsg").parent().show();
}

function setInfoOrErrorMsgBindVein(divMsg, txt) {
  $("#" + divMsg + "BindVeinDivMsg").html(txt);
  $("#" + divMsg + "BindVeinDivMsg").parent().show();
}
function setInfoOrErrorMsgBindEyekey(divMsg, txt) {
  $("#" + divMsg + "BindEyekeyDivMsg").html(txt);
  $("#" + divMsg + "BindEyekeyDivMsg").parent().show();
}

/**  显示提示信息。*/
function setMsg(type, txt) {
  console.log(type);
  var divMsg = document.getElementById(type + "DivMsg");
  $(divMsg).html(txt);
  //  $(divMsg).parent().css("visibility", "visible");
  $(divMsg).parent().css("display", "block");
}


/** 二层错误提示信息： 显示提示信息。*/
function setMsgPop(type, txt) {
    if(type == 'errorPop2'){
        document.getElementById("authMethodError").style.display = "block";
        $('#authMethodError').text(txt);
    }else{
        var divMsg = document.getElementById(type + "DivMsg");
        $(divMsg).html(txt);
        $(divMsg).parent().css("display", "block");
    }

}

/**  显示提示信息。*/
function setMsg2(type, txt) {
  var divMsg = document.getElementById(type + "DivMsg");
  divMsg.className = "aui-message " + type;
  var str = "<span class='aui-icon icon-" + type + "'></span><p>" + txt + "</p>";
  divMsg.innerHTML = str;
}

function setInfoOrErrorMsgBindCert(divMsg, txt) {
  $("#" + divMsg + "BindCertDivMsg").html(txt);
  $("#" + divMsg + "BindCertDivMsg").parent().show();
}

/**  显示提示信息 */
function setLoginMsg(id, divMsg, txt) {
  if ( id != "#fs5_checkcode" && id != "#fs4_checkcode" && id != "#fs3_checkcode") {
      // divMsg.html(txt);
      //divMsg.parent().css("visibility", "visible");
      // divMsg.parent().css("display", "block");
      $(id).addClass("input-error");
      $(id).parent().children(".input-error-tip").html(txt);
  } else { // 用户名密码、用户名密码+证书认证方式；这两个认证方式下，少一个动态验证码（短信验证码）输入框，将提示信息放在otpOrSmsErrorDivMsg这个div中
      $("#otpOrSmsErrorDivMsg").html(txt);
      // $("#otpOrSmsErrorDivMsg").parent().css("visibility", "visible");
      $("#otpOrSmsErrorDivMsg").parent().css("display", "block");
  }

  $(":submit").removeAttr("disabled");
}

function settime(obj) {
  if (countdown == 0) {
      obj.removeAttr("disabled");
      obj.val(I18NMessage.sendSMSTip);
      countdown = smsCoolingTime;
      return;
  } else {
      obj.attr("disabled", true);
      obj.val(I18NMessage.sendSMSResendTip + "(" + countdown + ")");
      countdown--;
  }
  setTimeout(function () {
      settime(obj)
  }, 1000);
}

function foreachAuthList(authType) {
  var temp;
  for (var i = 0; i < AUTH_LIST.length; i++) {
      var authTemp = AUTH_LIST[i];
      if (authTemp.code == authType) {
          temp = authTemp;
          break;
      }
  }
  return temp;
}


/**  优化参数后显示提示信息 */
function setLoginMessage(id, txt) { // id：id的值，不带"#"；txt：提示信息
  var tmpId = id.split("_")[1];
  var divMsg = $("#" + tmpId + "ErrorDivMsg");
  if (id != "j_checkcode" && id != "fs5_checkcode") {
      // divMsg.html(txt);
      //  divMsg.parent().css("visibility", "visible");
      // divMsg.parent().css("display", "block");

      $(id).addClass("input-error");
      $(id).parent().children(".input-error-tip").html(txt);

//		if(id == "sms_otpOrSms"){
//			$("#otpOrSmsErrorDivMsg").parent().css("margin-top","25px");
//		}
  } else { // 对应用户名密码认证方式下对应的验证码，该认证方式下，少一个输入框，防止引起错位
      $("#otpOrSmsErrorDivMsg").html(txt);
      // $("#otpOrSmsErrorDivMsg").parent().css("visibility", "visible");
      $("#otpOrSmsErrorDivMsg").parent().css("display", "block");


//		$("#otpOrSmsErrorDivMsg").parent().css("margin-top","25px");
  }
}

//清除校验提示信息
function clearMsg(input) {
  if (input.id != "j_checkcode" && input.id != "fs5_checkcode") {
      var inputMsgId = input.id.split("_")[1];
      var inputMsg = $("#" + inputMsgId + "ErrorDivMsg");
      // inputMsg.parent().css("visibility", "hidden");
      inputMsg.parent().css("display", "none");

  } else {
      var inputMsg = $("#otpOrSmsErrorDivMsg");
      // inputMsg.parent().css("visibility", "hidden");
      inputMsg.parent().css("display", "none");
  }
  $(input.id).removeClass("input-error");
  $(input.id).parent().children(".input-error-tip").html("");
}

function setInfoOrErrorMsgBindFido(divMsg, txt) {
  $("#" + divMsg + "BindFidoDivMsg").html(txt);
  $("#" + divMsg + "BindFidoDivMsg").parent().show();
}

function ajaxError(xhr, state) {
  closeWindow();
}

//窗口关闭事件
function closeWindow() {
  var userAgent = navigator.userAgent;

  if (userAgent.indexOf("Firefox") != -1 || userAgent.indexOf("Chrome") != -1) {
      window.location.href = "about:blank";
      document.title = "about:blank";
  } else {
      window.opener = null;
      window.open('', '_self');
      window.close();
  }
}
