// 登录form字段校验
function validateLoginFields(formId){
    $("#errorDivMsg").parent().hide(); // 点击登录时，清除认证info和error提示信息
    $("#infoDivMsg").parent().hide();
//	$(":submit").attr("disabled",true);
    var usernameFlag = true;
    var passwordFlag = true;
    var checkcodeFlag = true;
    var otpFlag = true;
    var smsFlag = true;
    var flag;
    var usernameId;
    var passwrodId;
    var checkcodeId;
    var otpId;
    var smsId;
    var form = document.getElementById(formId);
    var inputs = form.getElementsByTagName('input');//form.getElementsByTagName("input");
//	var inputs = form.getElementsByTagName("input");
    var authenticatedFlag = $("#authenticatedFlag").val();
    for (var i = 0; i < inputs.length; i++) {
        var inputName = inputs[i].name;
        var inputId = inputs[i].id;
        if (inputName == "j_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        } else if (inputName == "j_password") {
            if (undefined == authenticatedFlag || authenticatedFlag == "false") { // 认证二次拦截，不校验密码
                passwordFlag = validateLoginField("#" + inputId, /^.{1,30}$/, "password", false, true);
            }
            passwordId = inputId;
        } else if (inputName == "j_otpcode") {
            otpFlag = validateLoginField("#" + inputId, /^[0-9]{1,6}$/, "otpcode", false, true);
            otpId = inputId;
        } else if (inputName == "sms_checkcode") {
            smsFlag = validateLoginField("#" + inputId, /^[0-9]{1,6}$/, "smscode", false, true);
            smsId = inputId;
        } else if (inputName == "j_checkcode") {
            if ($("#" + inputId).parent().parent().css("display") == 'block') {
                checkcodeFlag = validateLoginField("#" + inputId, /^[A-Za-z0-9]{4}$/, "checkcode", false, true);
                checkcodeId = inputId;
            }
        }else if(inputName == "fs41_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }else if(inputName == "fs31_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }else if(inputName == "fs44_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }else if(inputName == "fs45_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }else if(inputName == "fs46_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }else if(inputName == "fs47_username") {
            usernameFlag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, true);
            usernameId = inputId;
        }
    }
    // console.log('smsFlag:', smsFlag);

    //前台校验，从上往下校验登入框哪些检验没通过，将焦点放在第一个校验没通过的地方
    // if (!usernameFlag) {
    //     var tmpVal = $("#" + usernameId).val();
    //     if (tmpVal == G_MAIN_USERNAME_TIP) {
    //         tmpVal = "";
    //         $("#" + usernameId).css("color", "#333333");
    //     }
    //     $("#" + usernameId).val("").focus().val(tmpVal);
    // } else if (!passwordFlag) {
    //     var tmpVal = $("#" + passwordId).val();
    //     $("#" + passwordId).val("").focus().val(tmpVal);
    // } else if (!otpFlag) {
    //     var tmpVal = $("#" + otpId).val();
    //     if (tmpVal == I18NMessage.loginOTPTip) {
    //         tmpVal = "";
    //         $("#" + otpId).css("color", "#333333");
    //     }
    //     $("#" + otpId).val("").focus().val(tmpVal);
    // } else if (!smsFlag) {
    //     var tmpVal = $("#" + smsId).val();
    //     if (tmpVal == I18NMessage.loginCheckMessageCodeTip) {
    //         tmpVal = "";
    //         $("#" + smsId).css("color", "#333333");
    //     }
    //     $("#" + smsId).val("").focus().val(tmpVal);
    // } else if (!checkcodeFlag) {
    //     var tmpVal = $("#" + checkcodeId).val();
    //     if (tmpVal == I18NMessage.loginCheckCodeTip) {
    //         tmpVal = "";
    //         $("#" + checkcodeId).css("color", "#333333");
    //     }
    //     $("#" + checkcodeId).val("").focus().val(tmpVal);
    // }
    flag = usernameFlag && passwordFlag && otpFlag && smsFlag && checkcodeFlag;
    // console.log('flag:', flag);
    if (flag) {
	    $("#loginButton").attr("disabled", "disabled");
	    $("#loginButton").html(login2);
        switch_tab(formId);
        saveupForm();
    }
    return false;
}

function validateLoginField(id, regex, message, trim, showNullMsg) {
    $(id).removeClass('input-error');
    $(id).parent().children('.input-error-tip').html('');

    var tmpId = id.split("_")[1];
    if (tmpId == "otpOrSms") {
        tmpId = "password";
    }
    var divMsg = $("#" + tmpId + "ErrorDivMsg");
    var value = trim ? $.trim(toSBC($(id).val())) : toSBC($(id).val());
    if (undefined == value) {
        return true;
    }
    if (value != '' && value != I18NMessage.loginOTPTip && value != I18NMessage.loginCheckMessageCodeTip && value != I18NMessage.loginCheckCodeTip && !regex.test(value)) {
        var errormessage = "I18NMessage." + message + "Errormsg";
        setLoginMsg(id, divMsg, eval(errormessage));
        if(errormessage =="I18NMessage.checkcodeErrormsg"){
            //console.log($(id).parent('.yzmBox').next('.yzmPic')[0].children[0].id);
            updateCheckCodeImg($(id).parent('.yzmBox').next('.yzmPic')[0].children[0].id);

        }
        return false;
    } else if (value == G_MAIN_USERNAME_TIP || value == '' || value == I18NMessage.loginUserAccountTip
        || value == I18NMessage.loginOTPTip || value == I18NMessage.loginCheckMessageCodeTip || value == I18NMessage.loginCheckCodeTip) {
        if (showNullMsg) {
            var nullmessage = "I18NMessage." + message + "Nullmsg";
            setLoginMsg(id, divMsg, eval(nullmessage));
        }
        return false;
    }

    /*  $("#" + tmpId + "ErrorDivMsg").parent().css("visibility", "hidden");
      $("#otpOrSmsErrorDivMsg").parent().css("visibility", "hidden");*/
    $("#" + tmpId + "ErrorDivMsg").parent().css("display", "none");
    $("#otpOrSmsErrorDivMsg").parent().css("display", "none");
    return true;
}

//input失去焦点时进行校验
function inputOnblur(input) {
    var inputName = input.name;
    var inputId = input.id;
    var flag = false;
    if (inputName == "j_username") {
        flag = validateLoginField("#" + inputId, /^.{1,64}$/, "username", true, false);
    } else if (inputName == "j_password") {
        flag = validateLoginField("#" + inputId, /^.{1,30}$/, "password", false, false);
    } else if (inputName == "j_otpcode") {
        flag = validateLoginField("#" + inputId, /^[0-9]{1,6}$/, "otpcode", false, false);
    } else if (inputName == "sms_checkcode") {
        flag = validateLoginField("#" + inputId, /^[0-9]{1,6}$/, "smscode", false, false);
    } else if (inputName == "j_checkcode") {
        flag = validateLoginField("#" + inputId, /^[A-Za-z0-9]{4}$/, "checkcode", false, false);
    }
    return flag;
}

function validform() {
    return $("#modifyPwdForm").validate({
        rules: {
            fs1_password: {
                required: true,
            },
            fs1_passwordNew: {
                required: true,
                isNewPwdRule: false,
            },
            fs1_passwordQr: {
                required: true,
                isNewQrPwdRule: false,
                equalTo: "#fs1_passwordNew",
            }
        },
        messages: {
            fs1_password: {
                required: I18NMessage.modifyPwdPasswordNullmsg,
            },
            fs1_passwordNew: {
                required: I18NMessage.modifyPwdNewPasswordNullmsg,
            },
            fs1_passwordQr: {
                required: I18NMessage.modifyPwdConfirmationPasswordNullmsg,
                equalTo: I18NMessage.modifyPwdNewPasswordNotEqualmsg,
            }
        },
        errorPlacement: function (error, element) { //错误信息位置设置方法
            if (element[0].id == "fs1_password") {
                $("#errorPwdRuleDivMsg1").html("");
                $("#errorPwdRuleDivMsg1").show();
                error.appendTo($("#errorPwdRuleDivMsg1")); //这里的element是录入数据的对象
            }
            if (element[0].id == "fs1_passwordNew") {
                $("#errorPwdRuleDivMsg2").html("");
                $("#errorPwdRuleDivMsg2").show();
                // error.appendTo($("#errorPwdRuleDivMsg2")); //这里的element是录入数据的对象
            }
            if (element[0].id == "fs1_passwordQr") {
                $("#errorPwdRuleDivMsg3").html("");
                $("#errorPwdRuleDivMsg3").show();
                error.appendTo($("#errorPwdRuleDivMsg3")); //这里的element是录入数据的对象
            }
            $("#" + element[0].id).addClass('input-error')
            $("#" + element[0].id).parent().children('.input-error-tip').html(error[0].innerText);
        },
        errorContainer: "#errorPwdRuleDiv",
        success: function (label) {
          if (label[0].htmlFor == "fs1_password") {
              $("#errorPwdRuleDivMsg1").hide();
          }
          if (label[0].htmlFor == "fs1_passwordNew") {
              $("#errorPwdRuleDivMsg2").hide();
          }
          if (label[0].htmlFor == "fs1_passwordQr") {
              $("#errorPwdRuleDivMsg3").hide();
          }
          $("#" + label[0].htmlFor).removeClass('input-error')
          $("#" + label[0].htmlFor).parent().children('.input-error-tip').html('');
        },
    });
}

