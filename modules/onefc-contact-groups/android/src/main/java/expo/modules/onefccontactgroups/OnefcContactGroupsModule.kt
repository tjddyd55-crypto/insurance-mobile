package expo.modules.onefccontactgroups

import android.Manifest
import android.content.pm.PackageManager
import android.provider.ContactsContract
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OnefcContactGroupsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OnefcContactGroups")

    AsyncFunction("getGroups") {
      val context = requireNotNull(appContext.reactContext)
      check(context.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED)
      val resolver = context.contentResolver
      val groups = LinkedHashMap<String, Pair<String, MutableSet<String>>>()
      resolver.query(
        ContactsContract.Groups.CONTENT_URI,
        arrayOf(ContactsContract.Groups._ID, ContactsContract.Groups.TITLE),
        "${ContactsContract.Groups.DELETED}=0",
        null,
        ContactsContract.Groups.TITLE
      )?.use { cursor ->
        while (cursor.moveToNext()) {
          val title = cursor.getString(1)?.trim().orEmpty()
          if (title.isNotEmpty()) groups[cursor.getString(0)] = title to LinkedHashSet()
        }
      } ?: error("Could not read contact groups")

      resolver.query(
        ContactsContract.Data.CONTENT_URI,
        arrayOf(ContactsContract.CommonDataKinds.GroupMembership.GROUP_ROW_ID, ContactsContract.Data.CONTACT_ID),
        "${ContactsContract.Data.MIMETYPE}=?",
        arrayOf(ContactsContract.CommonDataKinds.GroupMembership.CONTENT_ITEM_TYPE),
        null
      )?.use { cursor ->
        while (cursor.moveToNext()) {
          if (!cursor.isNull(1)) groups[cursor.getString(0)]?.second?.add(cursor.getString(1))
        }
      } ?: error("Could not read contact group membership")

      groups.map { (id, group) -> mapOf("id" to id, "name" to group.first, "contactIds" to group.second.toList()) }
    }
  }
}
